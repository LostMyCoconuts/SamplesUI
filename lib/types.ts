// Client-safe types (no better-sqlite3 import) shared between API responses and UI.

export type Root = {
  id: number;
  path: string;
  name: string;
  added_at: number;
  last_scan_at: number | null;
};

export type Sample = {
  id: number;
  root_id: number;
  rel_path: string;
  dir_path: string;
  filename: string;
  extension: string;
  pack_name: string | null;
  duration_sec: number | null;
  sample_rate: number | null;
  channels: number | null;
  bit_depth: number | null;
  file_size: number | null;
  file_mtime: number;
  indexed_at: number;
  meta_bpm: number | null;
  meta_key: string | null;
  meta_artist: string | null;
  meta_genre: string | null;
  meta_description: string | null;
  user_title: string | null;
  user_bpm: number | null;
  user_key: string | null;
  user_category: string | null;
  user_notes: string | null;
  user_rating: number | null;
  is_favorite: number;
  missing: number;
  tags: string[];
};

export function effectiveBpm(s: Sample): number | null {
  return s.user_bpm ?? s.meta_bpm;
}

export function effectiveKey(s: Sample): string | null {
  return s.user_key ?? s.meta_key;
}

export function effectiveTitle(s: Sample): string {
  return s.user_title || s.filename;
}

export type FolderNode = {
  name: string;
  path: string;
  count: number;
  children: FolderNode[];
};

export type ScanProgress = {
  scanned: number;
  added: number;
  updated: number;
  unchanged: number;
  missing: number;
  errors: number;
};

export type ScanStatus = {
  status: "idle" | "scanning" | "done" | "error";
  progress: ScanProgress | null;
  error: string | null;
  startedAt: number | null;
  finishedAt: number | null;
};
