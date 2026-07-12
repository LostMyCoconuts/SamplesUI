# Sample Library Browser — Project Spec

## Goal

A local, self-hosted, web-based UI for browsing and previewing a large disk-based
sample library (Ghosthack packs and similar), so samples can be found and
auditioned quickly outside of Cubase's Media Bay, then dragged into a project.

This is a personal tool, not a product. Optimize for speed of search/preview and
low setup friction over polish.

## Core requirements

1. Point the tool at one or more root folders (e.g. `D:\Samples\Ghosthack`,
   `D:\Samples\Other`). It recursively scans for audio files (`.wav`, `.aiff`,
   `.mp3`, `.flac`).
2. Build a searchable index: filename, folder/pack name, and any metadata
   embedded in the file (BWF/iXML chunks often carry key/BPM/category info in
   commercial sample packs — extract what's there, don't require it).
3. Fast fuzzy text search across filename + pack name + tags, plus optional
   filters for BPM range and musical key if that metadata is present.
4. Click-to-preview playback directly in the browser, instant start, no
   perceptible load delay on repeated triggering (this is the single most
   important UX property — browsing a folder of one-shots by clicking through
   them fast is the whole point).
5. Waveform display for the currently selected sample.
6. User-added tags/favorites stored locally (SQLite), independent of the
   original files — never write to or rename the source files.
7. Drag a sample out of the browser tab directly into Cubase (native
   OS drag-out from the browser to another application window).
8. Re-scan / watch for new files so newly purchased packs show up without
   restarting the app.

## Explicit non-goals (skip these, resist scope creep)

- No cloud sync, no multi-user, no auth.
- No audio editing (trimming, fades, format conversion) — this is a browser,
  not an editor.
- No waveform-similarity / ML-based "find similar sample" search. Text +
  metadata filtering is enough for v1.
- No VST/plugin packaging. It's a browser tab running alongside Cubase, not a
  DAW-embedded panel.

## Tech stack

- **Next.js** (App Router) — matches existing stack knowledge, single
  codebase for API + UI.
- **better-sqlite3** for the local index — fast synchronous reads, zero setup,
  file lives next to the project.
- **music-metadata** (npm) for reading embedded WAV/BWF/iXML/ID3 metadata.
- **chokidar** for watching sample root folders for new/changed files.
- **Fuse.js** for fuzzy client-side or server-side text search over the
  indexed records.
- **Web Audio API** (`AudioContext` + `AudioBufferSourceNode`) for playback —
  do NOT use `<audio>` elements for the one-shot preview path, the load/decode
  latency is noticeable on rapid clicking. Decode once per file into an
  `AudioBuffer`, cache decoded buffers in memory (LRU, cap ~200MB) so
  re-clicking a recently played sample is instant.
- Canvas-based waveform rendering from the decoded `AudioBuffer` (no need for
  a waveform library — it's a simple min/max peak draw over the buffer).
- Runs entirely on `localhost`, single user, no auth needed.

## Data model (SQLite)

```
samples
  id            INTEGER PRIMARY KEY
  path          TEXT UNIQUE NOT NULL   -- absolute path, source of truth
  filename      TEXT NOT NULL
  pack_name     TEXT                   -- derived from folder structure
  root_id       INTEGER                -- which configured root this came from
  duration_sec  REAL
  sample_rate   INTEGER
  bpm           REAL                   -- from metadata if present
  musical_key   TEXT                   -- from metadata if present
  file_mtime    INTEGER                -- for detecting changes on rescan
  indexed_at    INTEGER

tags
  id            INTEGER PRIMARY KEY
  name          TEXT UNIQUE NOT NULL

sample_tags
  sample_id     INTEGER REFERENCES samples(id)
  tag_id        INTEGER REFERENCES tags(id)

favorites
  sample_id     INTEGER PRIMARY KEY REFERENCES samples(id)

roots
  id            INTEGER PRIMARY KEY
  path          TEXT UNIQUE NOT NULL
```

## Architecture

```
/app
  /api
    /scan          POST -> trigger a rescan of configured roots
    /samples        GET -> query/search endpoint, params: q, bpmMin, bpmMax,
                            key, tag, favoritesOnly, packName
    /samples/[id]/audio   GET -> streams the raw audio file for playback
    /tags           POST/DELETE -> add/remove a tag on a sample
    /favorites      POST/DELETE -> toggle favorite
    /roots          GET/POST/DELETE -> manage watched root folders
  /page.tsx          main browser UI (search bar, filters, results list,
                      waveform + transport for selected sample)
/lib
  scanner.ts         walks roots, extracts metadata, upserts into SQLite
  watcher.ts         chokidar wrapper, calls scanner incrementally on change
  db.ts               better-sqlite3 setup + prepared statements
  search.ts           Fuse.js index build + query
/components
  SearchBar.tsx
  FilterPanel.tsx      (BPM range, key, tag, favorites-only)
  ResultsList.tsx       virtualized list (react-window) — libraries can be
                        tens of thousands of files, must not render them all
  SamplePreview.tsx     waveform canvas + play/stop
  DragHandle.tsx        implements native drag-out
```

## Native drag-out to Cubase

The browser can initiate an OS-level file drag using the (non-standard but
Chromium-supported) approach of setting a `DownloadURL` data transfer type on
`dragstart`, pointing at a server route that serves the actual file. This is
the same mechanism Gmail/Google Drive use for "drag attachment to desktop."
Format:

```
DownloadURL: "audio/wav:sample-name.wav:http://localhost:PORT/api/samples/123/audio"
```

Confirm this works dragging into Cubase's Media Bay / audio track specifically
(Chromium-based drag-out generally works into most native apps, but verify
Cubase honors it since some DAWs have particular drop-target handling).

## Implementation order (suggested milestones)

1. **Scan + index**: CLI script or API route that walks a root folder, reads
   metadata, writes to SQLite. Verify against a real Ghosthack pack — check
   what metadata is actually embedded (may be little to none; be prepared to
   rely mostly on filename/folder parsing).
2. **Search API + basic list UI**: text search box, flat results list, no
   audio yet. Confirm search feels fast at real library scale (test with full
   library size, not a small sample).
3. **Playback**: Web Audio decode-and-cache, click-to-play, stop-on-click-away
   or auto-stop on next click (one-shot audition behavior, like a file
   browser's spacebar preview).
4. **Waveform + transport**: canvas draw of selected sample.
5. **Tags/favorites**: add/remove UI, filter by them.
6. **Watcher**: chokidar picks up newly added packs automatically.
7. **Drag-out to Cubase**: implement and manually test against Cubase.
8. **Polish**: keyboard navigation (arrow keys + space to move through results
   and preview — this will matter more than any other UI polish for daily
   use), remember last-used filters, virtualized list performance check at
   full library scale.

## Open questions to resolve during build

- How much useful metadata is actually embedded in the Ghosthack files vs.
  needing to be inferred from filename/folder naming conventions? Check a
  real sample early (step 1) before designing filter UI around fields that
  might be empty.
- Where do the sample libraries live — local disk, external drive, or NAS?
  Affects whether chokidar watching is reliable/performant (network drives can
  be flaky for file watching).
- Total library size (file count) — determines whether SQLite + Fuse.js in
  memory is sufficient or whether search needs to hit SQLite with indexed
  columns instead of loading everything into a JS fuzzy-search index.
