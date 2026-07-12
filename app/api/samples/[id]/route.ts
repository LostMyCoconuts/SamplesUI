import { NextRequest, NextResponse } from "next/server";
import { getDb, SampleRow } from "@/lib/db";

const EDITABLE_FIELDS = [
  "user_title",
  "user_bpm",
  "user_key",
  "user_category",
  "user_notes",
  "user_rating",
  "is_favorite",
] as const;

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const db = getDb();
  const sample = db.prepare(`SELECT * FROM samples WHERE id = ?`).get(Number(id)) as SampleRow | undefined;
  if (!sample) return NextResponse.json({ error: "not found" }, { status: 404 });

  const tags = db
    .prepare(`SELECT t.name FROM tags t JOIN sample_tags st ON st.tag_id = t.id WHERE st.sample_id = ?`)
    .all(sample.id) as { name: string }[];

  return NextResponse.json({ sample: { ...sample, tags: tags.map((t) => t.name) } });
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const body = await req.json();
  const db = getDb();

  const sample = db.prepare(`SELECT id FROM samples WHERE id = ?`).get(Number(id));
  if (!sample) return NextResponse.json({ error: "not found" }, { status: 404 });

  const updates: string[] = [];
  const args: (string | number | null)[] = [];
  for (const field of EDITABLE_FIELDS) {
    if (field in body) {
      updates.push(`${field} = ?`);
      args.push(body[field]);
    }
  }

  if (updates.length > 0) {
    args.push(Number(id));
    db.prepare(`UPDATE samples SET ${updates.join(", ")} WHERE id = ?`).run(...args);
  }

  const updated = db.prepare(`SELECT * FROM samples WHERE id = ?`).get(Number(id)) as SampleRow;
  return NextResponse.json({ sample: updated });
}
