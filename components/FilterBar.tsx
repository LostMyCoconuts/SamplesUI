"use client";

export type Filters = {
  q: string;
  bpmMin: string;
  bpmMax: string;
  key: string;
  favoritesOnly: boolean;
};

export default function FilterBar({
  filters,
  onChange,
  resultCount,
}: {
  filters: Filters;
  onChange: (f: Filters) => void;
  resultCount: number;
}) {
  return (
    <div className="flex items-center gap-2 px-4 py-3 border-b border-border">
      <input
        autoFocus
        value={filters.q}
        onChange={(e) => onChange({ ...filters, q: e.target.value })}
        placeholder="Search filename, pack, tags…"
        className="flex-1 bg-bg-panel-raised border border-border rounded px-3 py-1.5 text-sm text-text placeholder:text-text-faint focus:outline-none focus:border-accent-blue"
      />
      <input
        value={filters.bpmMin}
        onChange={(e) => onChange({ ...filters, bpmMin: e.target.value })}
        placeholder="BPM min"
        inputMode="numeric"
        className="w-24 bg-bg-panel-raised border border-border rounded px-2 py-1.5 text-sm text-text placeholder:text-text-faint focus:outline-none focus:border-accent-blue"
      />
      <input
        value={filters.bpmMax}
        onChange={(e) => onChange({ ...filters, bpmMax: e.target.value })}
        placeholder="BPM max"
        inputMode="numeric"
        className="w-24 bg-bg-panel-raised border border-border rounded px-2 py-1.5 text-sm text-text placeholder:text-text-faint focus:outline-none focus:border-accent-blue"
      />
      <input
        value={filters.key}
        onChange={(e) => onChange({ ...filters, key: e.target.value })}
        placeholder="Key"
        className="w-20 bg-bg-panel-raised border border-border rounded px-2 py-1.5 text-sm text-text placeholder:text-text-faint focus:outline-none focus:border-accent-blue"
      />
      <button
        onClick={() => onChange({ ...filters, favoritesOnly: !filters.favoritesOnly })}
        className={`px-3 py-1.5 rounded text-sm border ${
          filters.favoritesOnly
            ? "border-accent-amber text-accent-amber bg-accent-amber/10"
            : "border-border text-text-dim hover:text-text"
        }`}
      >
        ★ Favorites
      </button>
      <span className="text-xs text-text-faint whitespace-nowrap ml-1">{resultCount} results</span>
    </div>
  );
}
