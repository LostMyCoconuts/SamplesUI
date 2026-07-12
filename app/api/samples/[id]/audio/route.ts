import { NextRequest, NextResponse } from "next/server";
import fs from "node:fs";
import path from "node:path";
import { Readable } from "node:stream";
import { getDb } from "@/lib/db";

const MIME: Record<string, string> = {
  ".wav": "audio/wav",
  ".aiff": "audio/aiff",
  ".aif": "audio/aiff",
  ".mp3": "audio/mpeg",
  ".flac": "audio/flac",
};

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const db = getDb();
  const sample = db
    .prepare(
      `SELECT s.rel_path, s.filename, s.extension, r.path as root_path
       FROM samples s JOIN roots r ON r.id = s.root_id WHERE s.id = ?`
    )
    .get(Number(id)) as { rel_path: string; filename: string; extension: string; root_path: string } | undefined;

  if (!sample) return NextResponse.json({ error: "not found" }, { status: 404 });

  const absPath = path.join(sample.root_path, sample.rel_path);
  if (!fs.existsSync(absPath)) {
    return NextResponse.json({ error: "file missing on disk" }, { status: 410 });
  }

  const stat = fs.statSync(absPath);
  const mime = MIME[sample.extension] ?? "application/octet-stream";
  const range = req.headers.get("range");

  const headers: Record<string, string> = {
    "Content-Type": mime,
    "Accept-Ranges": "bytes",
    "Content-Disposition": `inline; filename="${encodeURIComponent(sample.filename)}"`,
  };

  if (range) {
    const match = /bytes=(\d+)-(\d*)/.exec(range);
    const start = match ? Number(match[1]) : 0;
    const end = match && match[2] ? Number(match[2]) : stat.size - 1;
    const chunkSize = end - start + 1;

    const stream = Readable.toWeb(fs.createReadStream(absPath, { start, end })) as ReadableStream;
    headers["Content-Range"] = `bytes ${start}-${end}/${stat.size}`;
    headers["Content-Length"] = String(chunkSize);

    return new NextResponse(stream, { status: 206, headers });
  }

  headers["Content-Length"] = String(stat.size);
  const stream = Readable.toWeb(fs.createReadStream(absPath)) as ReadableStream;
  return new NextResponse(stream, { status: 200, headers });
}
