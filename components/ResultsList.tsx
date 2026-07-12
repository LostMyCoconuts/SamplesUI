"use client";

import { List, type RowComponentProps } from "react-window";
import { effectiveBpm, effectiveKey, effectiveTitle, type Sample } from "@/lib/types";
import { getAudioMimeType } from "@/lib/mime";

function formatDuration(sec: number | null): string {
  if (sec === null) return "--:--";
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s.toString().padStart(2, "0")}`;
}

// Native OS-level drag-out (works into Cubase's Media Bay / track lane, plus
// most other native apps) via the Chromium-specific DownloadURL DataTransfer
// type — the same mechanism Gmail/Drive use for "drag attachment to desktop."
// The browser fetches the URL itself once the OS drop completes; no extra
// server work needed beyond the existing /audio route.
function handleDragStart(e: React.DragEvent, sample: Sample) {
  const mime = getAudioMimeType(sample.extension);
  const audioUrl = `${window.location.origin}/api/samples/${sample.id}/audio`;
  const downloadUrl = `${mime}:${encodeURIComponent(sample.filename)}:${audioUrl}`;

  e.dataTransfer.setData("DownloadURL", downloadUrl);
  e.dataTransfer.setData("text/uri-list", audioUrl);
  e.dataTransfer.setData("text/plain", sample.filename);
  e.dataTransfer.effectAllowed = "copy";
}

type RowProps = {
  samples: Sample[];
  selectedId: number | null;
  playingId: number | null;
  onSelect: (sample: Sample) => void;
  onToggleFavorite: (sample: Sample) => void;
  onReveal: (id: number) => void;
};

function Row({
  index,
  style,
  samples,
  selectedId,
  playingId,
  onSelect,
  onToggleFavorite,
  onReveal,
}: RowComponentProps<RowProps>) {
  const sample = samples[index];
  const isSelected = sample.id === selectedId;
  const isPlaying = sample.id === playingId;
  const bpm = effectiveBpm(sample);
  const key = effectiveKey(sample);

  return (
    <div
      style={style}
      onClick={() => onSelect(sample)}
      draggable={sample.missing === 0}
      onDragStart={(e) => handleDragStart(e, sample)}
      title={
        sample.missing === 0
          ? "Drag into apps that support it, or use Reveal to drag into Cubase"
          : undefined
      }
      className={`flex items-center gap-3 px-3 border-b border-border/60 cursor-pointer text-sm ${
        isSelected ? "bg-accent-blue/15" : "hover:bg-bg-panel-raised"
      }`}
    >
      <button
        onClick={(e) => {
          e.stopPropagation();
          onToggleFavorite(sample);
        }}
        className={`shrink-0 w-4 text-base leading-none ${
          sample.is_favorite ? "text-accent-amber" : "text-text-faint hover:text-accent-amber"
        }`}
        title="Toggle favorite"
      >
        {sample.is_favorite ? "★" : "☆"}
      </button>

      <span className={`shrink-0 w-4 ${isPlaying ? "text-accent-green" : "text-text-faint"}`}>
        {isPlaying ? "▶" : ""}
      </span>

      <span className="flex-1 truncate" title={sample.rel_path}>
        {effectiveTitle(sample)}
      </span>

      <span className="shrink-0 w-32 truncate text-text-dim" title={sample.pack_name ?? ""}>
        {sample.pack_name ?? "—"}
      </span>

      <span className="shrink-0 w-14 text-right text-text-dim">{bpm ? Math.round(bpm) : "—"}</span>
      <span className="shrink-0 w-12 text-text-dim">{key ?? "—"}</span>
      <span className="shrink-0 w-12 text-right text-text-faint font-mono text-xs">
        {formatDuration(sample.duration_sec)}
      </span>

      <button
        onClick={(e) => {
          e.stopPropagation();
          onReveal(sample.id);
        }}
        disabled={sample.missing === 1}
        title="Reveal in Explorer (drag from there into Cubase)"
        className="shrink-0 w-5 text-text-faint hover:text-accent-blue-light disabled:opacity-30 disabled:hover:text-text-faint"
      >
        ⧉
      </button>
    </div>
  );
}

export default function ResultsList({
  samples,
  selectedId,
  playingId,
  onSelect,
  onToggleFavorite,
  onReveal,
}: RowProps) {
  return (
    <div className="flex-1 min-h-0 flex flex-col">
      <div className="flex items-center gap-3 px-3 py-1.5 text-xs font-semibold uppercase tracking-wide text-text-faint border-b border-border">
        <span className="w-4" />
        <span className="w-4" />
        <span className="flex-1">Name</span>
        <span className="w-32">Pack</span>
        <span className="w-14 text-right">BPM</span>
        <span className="w-12">Key</span>
        <span className="w-12 text-right">Len</span>
        <span className="w-5" />
      </div>
      <div className="flex-1 min-h-0">
        {samples.length === 0 ? (
          <div className="p-8 text-center text-text-faint text-sm">No samples match your filters.</div>
        ) : (
          <List
            rowComponent={Row}
            rowCount={samples.length}
            rowHeight={34}
            rowProps={{ samples, selectedId, playingId, onSelect, onToggleFavorite, onReveal }}
            style={{ height: "100%" }}
          />
        )}
      </div>
    </div>
  );
}
