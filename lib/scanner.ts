import fs from "node:fs";
import path from "node:path";
import { getDb, RootRow } from "./db";
import { extractMetadata } from "./metadata";

const AUDIO_EXTENSIONS = new Set([".wav", ".aiff", ".aif", ".mp3", ".flac"]);

export type ScanProgress = {
  scanned: number;
  added: number;
  updated: number;
  unchanged: number;
  missing: number;
  errors: number;
};

function* walk(dir: string): Generator<string> {
  let entries: fs.Dirent[];
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return; // permission errors etc — skip this branch, don't kill the whole scan
  }
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      yield* walk(full);
    } else if (entry.isFile()) {
      const ext = path.extname(entry.name).toLowerCase();
      if (AUDIO_EXTENSIONS.has(ext)) yield full;
    }
  }
}

// Splits a relative path into (dirPath, packName) where packName is the
// first path segment under the root — the natural "pack" grouping for
// commercial sample libraries laid out as Root/PackName/.../file.wav
function derivePackAndDir(relPath: string): { dirPath: string; packName: string | null } {
  const parts = relPath.split(path.sep).slice(0, -1);
  return {
    dirPath: parts.join("/"),
    packName: parts.length > 0 ? parts[0] : null,
  };
}

export async function scanRoot(
  root: RootRow,
  onProgress?: (p: ScanProgress) => void
): Promise<ScanProgress> {
  const db = getDb();
  const progress: ScanProgress = { scanned: 0, added: 0, updated: 0, unchanged: 0, missing: 0, errors: 0 };

  const findStmt = db.prepare(
    `SELECT id, file_mtime FROM samples WHERE root_id = ? AND rel_path = ?`
  );
  const insertStmt = db.prepare(`
    INSERT INTO samples (
      root_id, rel_path, dir_path, filename, extension, pack_name,
      duration_sec, sample_rate, channels, bit_depth, file_size, file_mtime, indexed_at,
      meta_bpm, meta_key, meta_artist, meta_genre, meta_description, missing
    ) VALUES (
      @root_id, @rel_path, @dir_path, @filename, @extension, @pack_name,
      @duration_sec, @sample_rate, @channels, @bit_depth, @file_size, @file_mtime, @indexed_at,
      @meta_bpm, @meta_key, @meta_artist, @meta_genre, @meta_description, 0
    )
  `);
  const updateStmt = db.prepare(`
    UPDATE samples SET
      duration_sec = @duration_sec, sample_rate = @sample_rate, channels = @channels,
      bit_depth = @bit_depth, file_size = @file_size, file_mtime = @file_mtime,
      indexed_at = @indexed_at, meta_bpm = @meta_bpm, meta_key = @meta_key,
      meta_artist = @meta_artist, meta_genre = @meta_genre, meta_description = @meta_description,
      missing = 0
    WHERE id = @id
  `);
  const markMissingStmt = db.prepare(
    `UPDATE samples SET missing = 1 WHERE root_id = ? AND rel_path NOT IN (SELECT value FROM json_each(?))`
  );
  const touchRootStmt = db.prepare(`UPDATE roots SET last_scan_at = ? WHERE id = ?`);

  const seenRelPaths: string[] = [];

  for (const absPath of walk(root.path)) {
    const relPath = path.relative(root.path, absPath);
    seenRelPaths.push(relPath);
    progress.scanned++;

    let stat: fs.Stats;
    try {
      stat = fs.statSync(absPath);
    } catch {
      progress.errors++;
      continue;
    }
    const mtime = Math.floor(stat.mtimeMs);
    const existing = findStmt.get(root.id, relPath) as { id: number; file_mtime: number } | undefined;

    if (existing && existing.file_mtime === mtime) {
      progress.unchanged++;
      continue;
    }

    const { dirPath, packName } = derivePackAndDir(relPath);
    const filename = path.basename(absPath);
    const extension = path.extname(absPath).toLowerCase();
    const meta = await extractMetadata(absPath, filename);

    const row = {
      root_id: root.id,
      rel_path: relPath,
      dir_path: dirPath,
      filename,
      extension,
      pack_name: packName,
      duration_sec: meta.duration_sec,
      sample_rate: meta.sample_rate,
      channels: meta.channels,
      bit_depth: meta.bit_depth,
      file_size: stat.size,
      file_mtime: mtime,
      indexed_at: Date.now(),
      meta_bpm: meta.meta_bpm,
      meta_key: meta.meta_key,
      meta_artist: meta.meta_artist,
      meta_genre: meta.meta_genre,
      meta_description: meta.meta_description,
    };

    if (existing) {
      updateStmt.run({ ...row, id: existing.id });
      progress.updated++;
    } else {
      insertStmt.run(row);
      progress.added++;
    }

    if (progress.scanned % 25 === 0) onProgress?.(progress);
  }

  const missingResult = markMissingStmt.run(root.id, JSON.stringify(seenRelPaths));
  progress.missing = missingResult.changes;

  touchRootStmt.run(Date.now(), root.id);
  onProgress?.(progress);
  return progress;
}
