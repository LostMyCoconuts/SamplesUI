import Fuse from "fuse.js";
import { SampleRow } from "./db";

export function fuzzyFilter(rows: SampleRow[], query: string): SampleRow[] {
  if (!query.trim()) return rows;

  const fuse = new Fuse(rows, {
    keys: [
      { name: "filename", weight: 2 },
      { name: "pack_name", weight: 1.5 },
      { name: "dir_path", weight: 1 },
      { name: "user_title", weight: 1.5 },
      { name: "user_category", weight: 1 },
      { name: "meta_key", weight: 0.5 },
    ],
    threshold: 0.35,
    ignoreLocation: true,
  });

  return fuse.search(query).map((r) => r.item);
}
