"use client";

import { useState } from "react";
import type { Sample } from "@/lib/types";

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block mb-3">
      <span className="block text-xs font-semibold text-text-faint uppercase tracking-wide mb-1">
        {label}
      </span>
      {children}
    </label>
  );
}

const inputClass =
  "w-full bg-bg-panel-raised border border-border rounded px-2 py-1.5 text-sm text-text focus:outline-none focus:border-accent-blue";

type DetailPanelProps = {
  sample: Sample | null;
  onPatch: (id: number, patch: Partial<Sample>) => void;
  onAddTag: (id: number, name: string) => void;
  onRemoveTag: (id: number, name: string) => void;
  onPlay: (sample: Sample) => void;
  onReveal: (id: number) => void;
  isPlaying: boolean;
};

export default function DetailPanel({ sample, ...rest }: DetailPanelProps) {
  if (!sample) {
    return (
      <div className="w-80 shrink-0 border-l border-border bg-bg-panel/60 flex items-center justify-center text-text-faint text-sm p-6 text-center">
        Select a sample to view and edit its metadata.
      </div>
    );
  }

  // Keying by sample.id (React's recommended pattern for "reset state when a
  // prop changes") remounts the form fresh per sample instead of syncing via
  // an effect.
  return <DetailPanelForm key={sample.id} sample={sample} {...rest} />;
}

function DetailPanelForm({
  sample,
  onPatch,
  onAddTag,
  onRemoveTag,
  onPlay,
  onReveal,
  isPlaying,
}: DetailPanelProps & { sample: Sample }) {
  const [title, setTitle] = useState(sample.user_title ?? "");
  const [bpm, setBpm] = useState(sample.user_bpm != null ? String(sample.user_bpm) : "");
  const [key, setKey] = useState(sample.user_key ?? "");
  const [category, setCategory] = useState(sample.user_category ?? "");
  const [notes, setNotes] = useState(sample.user_notes ?? "");
  const [tagInput, setTagInput] = useState("");

  function commit(patch: Partial<Sample>) {
    onPatch(sample.id, patch);
  }

  return (
    <div className="w-80 shrink-0 border-l border-border bg-bg-panel/60 flex flex-col h-full overflow-y-auto">
      <div className="px-4 py-3 border-b border-border">
        <div className="flex items-center gap-2">
          <button
            onClick={() => onPlay(sample)}
            className="w-9 h-9 rounded-full gradient-card-green flex items-center justify-center text-white shrink-0"
            title="Play"
          >
            {isPlaying ? "■" : "▶"}
          </button>
          <div className="min-w-0 flex-1">
            <div className="text-sm font-medium truncate" title={sample.filename}>
              {sample.filename}
            </div>
            <div className="text-xs text-text-faint truncate" title={sample.rel_path}>
              {sample.rel_path}
            </div>
          </div>
          <button
            onClick={() => onReveal(sample.id)}
            disabled={sample.missing === 1}
            title="Reveal in Explorer (drag from there into Cubase)"
            className="shrink-0 w-8 h-8 rounded flex items-center justify-center text-text-faint hover:text-accent-blue-light hover:bg-bg-panel-raised disabled:opacity-30"
          >
            ⧉
          </button>
        </div>
      </div>

      <div className="px-4 py-4">
        <Field label="Display title (override)">
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            onBlur={() => commit({ user_title: title || null })}
            placeholder={sample.filename}
            className={inputClass}
          />
        </Field>

        <div className="grid grid-cols-2 gap-3">
          <Field label={`BPM ${sample.meta_bpm ? `(detected ${Math.round(sample.meta_bpm)})` : ""}`}>
            <input
              value={bpm}
              onChange={(e) => setBpm(e.target.value)}
              onBlur={() => commit({ user_bpm: bpm ? Number(bpm) : null })}
              inputMode="decimal"
              className={inputClass}
            />
          </Field>
          <Field label={`Key ${sample.meta_key ? `(detected ${sample.meta_key})` : ""}`}>
            <input
              value={key}
              onChange={(e) => setKey(e.target.value)}
              onBlur={() => commit({ user_key: key || null })}
              className={inputClass}
            />
          </Field>
        </div>

        <Field label="Category">
          <input
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            onBlur={() => commit({ user_category: category || null })}
            placeholder="kick, loop, fx…"
            className={inputClass}
          />
        </Field>

        <Field label="Notes">
          <textarea
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            onBlur={() => commit({ user_notes: notes || null })}
            rows={3}
            className={`${inputClass} resize-none`}
          />
        </Field>

        <Field label="Rating">
          <div className="flex gap-1">
            {[1, 2, 3, 4, 5].map((n) => (
              <button
                key={n}
                onClick={() => commit({ user_rating: sample.user_rating === n ? null : n })}
                className={`text-lg ${
                  (sample.user_rating ?? 0) >= n ? "text-accent-amber" : "text-text-faint"
                }`}
              >
                ★
              </button>
            ))}
          </div>
        </Field>

        <Field label="Tags">
          <div className="flex flex-wrap gap-1.5 mb-2">
            {sample.tags.map((t) => (
              <span
                key={t}
                className="inline-flex items-center gap-1 text-xs bg-bg-panel-raised border border-border rounded-full px-2 py-0.5"
              >
                {t}
                <button
                  onClick={() => onRemoveTag(sample.id, t)}
                  className="text-text-faint hover:text-danger"
                >
                  ×
                </button>
              </span>
            ))}
          </div>
          <input
            value={tagInput}
            onChange={(e) => setTagInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && tagInput.trim()) {
                onAddTag(sample.id, tagInput.trim());
                setTagInput("");
              }
            }}
            placeholder="Add tag, press Enter"
            className={inputClass}
          />
        </Field>

        <div className="mt-4 pt-4 border-t border-border text-xs text-text-faint space-y-1">
          <div>Duration: {sample.duration_sec ? `${sample.duration_sec.toFixed(2)}s` : "—"}</div>
          <div>Sample rate: {sample.sample_rate ? `${sample.sample_rate} Hz` : "—"}</div>
          <div>Channels: {sample.channels ?? "—"}</div>
          <div>Bit depth: {sample.bit_depth ?? "—"}</div>
          <div>Pack: {sample.pack_name ?? "—"}</div>
          {sample.missing === 1 && (
            <div className="text-danger">File not found on last scan — may have moved or been deleted.</div>
          )}
        </div>
      </div>
    </div>
  );
}
