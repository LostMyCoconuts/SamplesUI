import { NextRequest, NextResponse } from "next/server";
import { getDb, SampleRow } from "@/lib/db";
import { fuzzyFilter } from "@/lib/search";

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const q = sp.get("q") ?? "";
  const rootId = sp.get("rootId");
  const packName = sp.get("packName");
  const dirPath = sp.get("dirPath"); // folder and everything nested beneath it
  const bpmMin = sp.get("bpmMin");
  const bpmMax = sp.get("bpmMax");
  const key = sp.get("key");
  const tag = sp.get("tag");
  const favoritesOnly = sp.get("favoritesOnly") === "1";
  const includeMissing = sp.get("includeMissing") === "1";
  const limit = Math.min(Number(sp.get("limit") ?? 500), 2000);
  const offset = Number(sp.get("offset") ?? 0);

  const db = getDb();
  const clauses: string[] = [];
  const args: (string | number)[] = [];

  if (rootId) {
    clauses.push("s.root_id = ?");
    args.push(Number(rootId));
  }
  if (packName) {
    clauses.push("s.pack_name = ?");
    args.push(packName);
  }
  if (dirPath !== null) {
    // Recursive: include files directly in this folder plus everything in
    // subfolders, so folders that only contain subfolders aren't dead ends
    // in the list view. Escape LIKE wildcards so folder names containing
    // "%" or "_" don't cause spurious matches.
    const escaped = dirPath.replace(/[%_\\]/g, "\\$&");
    clauses.push("(s.dir_path = ? OR s.dir_path LIKE ? ESCAPE '\\')");
    args.push(dirPath, `${escaped}/%`);
  }
  if (bpmMin) {
    clauses.push("COALESCE(s.user_bpm, s.meta_bpm) >= ?");
    args.push(Number(bpmMin));
  }
  if (bpmMax) {
    clauses.push("COALESCE(s.user_bpm, s.meta_bpm) <= ?");
    args.push(Number(bpmMax));
  }
  if (key) {
    clauses.push("COALESCE(s.user_key, s.meta_key) = ?");
    args.push(key);
  }
  if (favoritesOnly) {
    clauses.push("s.is_favorite = 1");
  }
  if (!includeMissing) {
    clauses.push("s.missing = 0");
  }
  if (tag) {
    clauses.push(
      "s.id IN (SELECT sample_id FROM sample_tags st JOIN tags t ON t.id = st.tag_id WHERE t.name = ?)"
    );
    args.push(tag);
  }

  const where = clauses.length ? `WHERE ${clauses.join(" AND ")}` : "";

  // Fuzzy text search needs the candidate set in memory; SQL filters narrow it
  // down first so Fuse.js only ever ranks the relevant subset, not the whole library.
  const rows = db.prepare(`SELECT s.* FROM samples s ${where} ORDER BY s.pack_name, s.filename`).all(...args) as SampleRow[];

  const filtered = fuzzyFilter(rows, q);
  const total = filtered.length;
  const page = filtered.slice(offset, offset + limit);

  const tagStmt = db.prepare(
    `SELECT t.name FROM tags t JOIN sample_tags st ON st.tag_id = t.id WHERE st.sample_id = ?`
  );
  const withTags = page.map((row) => ({
    ...row,
    tags: (tagStmt.all(row.id) as { name: string }[]).map((t) => t.name),
  }));

  return NextResponse.json({ total, samples: withTags });
}
