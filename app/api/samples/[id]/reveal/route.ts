import { NextRequest, NextResponse } from "next/server";
import fs from "node:fs";
import path from "node:path";
import { getDb } from "@/lib/db";
import { revealInFileManager } from "@/lib/reveal";

export async function POST(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const db = getDb();
  const sample = db
    .prepare(
      `SELECT s.rel_path, r.path as root_path
       FROM samples s JOIN roots r ON r.id = s.root_id WHERE s.id = ?`
    )
    .get(Number(id)) as { rel_path: string; root_path: string } | undefined;

  if (!sample) return NextResponse.json({ error: "not found" }, { status: 404 });

  const absPath = path.join(sample.root_path, sample.rel_path);
  if (!fs.existsSync(absPath)) {
    return NextResponse.json({ error: "file missing on disk" }, { status: 410 });
  }

  revealInFileManager(absPath);
  return NextResponse.json({ ok: true });
}
