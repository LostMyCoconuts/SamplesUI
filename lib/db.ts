import Database from "better-sqlite3";
import path from "node:path";
import fs from "node:fs";

const DB_DIR = path.join(process.cwd(), ".data");
const DB_PATH = path.join(DB_DIR, "library.sqlite3");

function createSchema(db: Database.Database) {
  db.pragma("journal_mode = WAL");
  db.pragma("foreign_keys = ON");

  db.exec(`
    CREATE TABLE IF NOT EXISTS roots (
      id          INTEGER PRIMARY KEY,
      path        TEXT UNIQUE NOT NULL,
      name        TEXT NOT NULL,
      added_at    INTEGER NOT NULL,
      last_scan_at INTEGER
    );

    CREATE TABLE IF NOT EXISTS samples (
      id            INTEGER PRIMARY KEY,
      root_id       INTEGER NOT NULL REFERENCES roots(id) ON DELETE CASCADE,
      rel_path      TEXT NOT NULL,          -- path relative to root, source of truth for location
      dir_path      TEXT NOT NULL,          -- relative directory (for folder-tree reconstruction)
      filename      TEXT NOT NULL,
      extension     TEXT NOT NULL,
      pack_name     TEXT,                   -- derived from top-level folder under root

      duration_sec  REAL,
      sample_rate   INTEGER,
      channels      INTEGER,
      bit_depth     INTEGER,
      file_size     INTEGER,
      file_mtime    INTEGER NOT NULL,
      indexed_at    INTEGER NOT NULL,

      -- metadata extracted from the file itself (BWF/iXML/ID3), read-only, never edited
      meta_bpm      REAL,
      meta_key      TEXT,
      meta_artist   TEXT,
      meta_genre    TEXT,
      meta_description TEXT,

      -- user-editable overlay, stored only here, source asset is never touched
      user_title    TEXT,
      user_bpm      REAL,
      user_key      TEXT,
      user_category TEXT,
      user_notes    TEXT,
      user_rating   INTEGER,                -- 0-5
      is_favorite   INTEGER NOT NULL DEFAULT 0,

      missing       INTEGER NOT NULL DEFAULT 0, -- set 1 when not found on last rescan

      UNIQUE(root_id, rel_path)
    );

    CREATE INDEX IF NOT EXISTS idx_samples_root ON samples(root_id);
    CREATE INDEX IF NOT EXISTS idx_samples_pack ON samples(pack_name);
    CREATE INDEX IF NOT EXISTS idx_samples_dir ON samples(root_id, dir_path);
    CREATE INDEX IF NOT EXISTS idx_samples_favorite ON samples(is_favorite);

    CREATE TABLE IF NOT EXISTS tags (
      id    INTEGER PRIMARY KEY,
      name  TEXT UNIQUE NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sample_tags (
      sample_id INTEGER NOT NULL REFERENCES samples(id) ON DELETE CASCADE,
      tag_id    INTEGER NOT NULL REFERENCES tags(id) ON DELETE CASCADE,
      PRIMARY KEY (sample_id, tag_id)
    );
  `);
}

let dbInstance: Database.Database | null = null;

export function getDb(): Database.Database {
  if (dbInstance) return dbInstance;
  if (!fs.existsSync(DB_DIR)) fs.mkdirSync(DB_DIR, { recursive: true });
  const db = new Database(DB_PATH);
  createSchema(db);
  dbInstance = db;
  return db;
}

export type RootRow = {
  id: number;
  path: string;
  name: string;
  added_at: number;
  last_scan_at: number | null;
};

export type SampleRow = {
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
};
