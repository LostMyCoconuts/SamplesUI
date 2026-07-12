"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Sidebar from "@/components/Sidebar";
import FolderBrowseModal from "@/components/FolderBrowseModal";
import FilterBar, { type Filters } from "@/components/FilterBar";
import ResultsList from "@/components/ResultsList";
import DetailPanel from "@/components/DetailPanel";
import { audioEngine } from "@/lib/audioEngine";
import type { FolderNode, Root, Sample, ScanStatus } from "@/lib/types";

const emptyFilters: Filters = { q: "", bpmMin: "", bpmMax: "", key: "", favoritesOnly: false };

export default function Page() {
  const [roots, setRoots] = useState<Root[]>([]);
  const [selectedRootId, setSelectedRootId] = useState<number | null>(null);
  const [folderTree, setFolderTree] = useState<FolderNode[]>([]);
  const [selectedFolderPath, setSelectedFolderPath] = useState<string | null>(null);

  const [filters, setFilters] = useState<Filters>(emptyFilters);
  const [samples, setSamples] = useState<Sample[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [playingId, setPlayingId] = useState<number | null>(null);

  const [showBrowseModal, setShowBrowseModal] = useState(false);
  const [scanStatus, setScanStatus] = useState<ScanStatus | null>(null);

  const selectedSample = samples.find((s) => s.id === selectedId) ?? null;

  const loadRoots = useCallback(async () => {
    const res = await fetch("/api/roots");
    const json = await res.json();
    setRoots(json.roots);
  }, []);

  const loadFolderTree = useCallback(async (rootId: number | null) => {
    if (rootId === null) {
      setFolderTree([]);
      return;
    }
    const res = await fetch(`/api/folders?rootId=${rootId}`);
    const json = await res.json();
    setFolderTree(json.tree);
  }, []);

  const loadSamples = useCallback(async () => {
    const params = new URLSearchParams();
    if (filters.q) params.set("q", filters.q);
    if (selectedRootId !== null) params.set("rootId", String(selectedRootId));
    if (selectedFolderPath !== null) params.set("dirPath", selectedFolderPath);
    if (filters.bpmMin) params.set("bpmMin", filters.bpmMin);
    if (filters.bpmMax) params.set("bpmMax", filters.bpmMax);
    if (filters.key) params.set("key", filters.key);
    if (filters.favoritesOnly) params.set("favoritesOnly", "1");

    const res = await fetch(`/api/samples?${params.toString()}`);
    const json = await res.json();
    setSamples(json.samples);
  }, [filters, selectedRootId, selectedFolderPath]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- data fetch on mount
    loadRoots();
  }, [loadRoots]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- data fetch on root change
    loadFolderTree(selectedRootId);
    setSelectedFolderPath(null);
  }, [selectedRootId, loadFolderTree]);

  useEffect(() => {
    // Refetches from the server whenever filters/root/folder change — this is
    // a data sync with an external system (the API), not derived local state.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadSamples();
  }, [loadSamples]);

  // Poll scan progress while a scan is running for the currently selected root.
  useEffect(() => {
    if (selectedRootId === null) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout>;

    async function poll() {
      const res = await fetch(`/api/scan?rootId=${selectedRootId}`);
      const json: ScanStatus = await res.json();
      if (cancelled) return;
      setScanStatus(json);
      if (json.status === "scanning") {
        // Refresh the visible list/tree as files land, so a large first scan
        // is browsable immediately instead of showing nothing until it ends.
        loadSamples();
        loadFolderTree(selectedRootId);
        timer = setTimeout(poll, 1500);
      } else if (json.status === "done") {
        loadSamples();
        loadFolderTree(selectedRootId);
      }
    }
    poll();
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [selectedRootId, loadSamples, loadFolderTree]);

  async function handleAddRoot(path: string) {
    setShowBrowseModal(false);
    const res = await fetch("/api/roots", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ path }),
    });
    if (!res.ok) {
      const err = await res.json();
      alert(err.error ?? "Failed to add library");
      return;
    }
    const { root } = await res.json();
    await loadRoots();
    setSelectedRootId(root.id);
    await triggerScan(root.id);
  }

  async function handleDeleteRoot(id: number) {
    await fetch(`/api/roots/${id}`, { method: "DELETE" });
    if (selectedRootId === id) setSelectedRootId(null);
    await loadRoots();
  }

  async function triggerScan(rootId: number) {
    await fetch("/api/scan", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ rootId }),
    });
    setScanStatus({ status: "scanning", progress: null, error: null, startedAt: Date.now(), finishedAt: null });
  }

  async function patchSample(id: number, patch: Partial<Sample>) {
    setSamples((prev) => prev.map((s) => (s.id === id ? { ...s, ...patch } : s)));
    await fetch(`/api/samples/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch),
    });
  }

  async function toggleFavorite(sample: Sample) {
    await patchSample(sample.id, { is_favorite: sample.is_favorite ? 0 : 1 });
  }

  async function addTag(id: number, name: string) {
    await fetch("/api/tags", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ sampleId: id, name }),
    });
    setSamples((prev) => prev.map((s) => (s.id === id ? { ...s, tags: [...s.tags, name] } : s)));
  }

  async function removeTag(id: number, name: string) {
    await fetch(`/api/tags?sampleId=${id}&name=${encodeURIComponent(name)}`, { method: "DELETE" });
    setSamples((prev) =>
      prev.map((s) => (s.id === id ? { ...s, tags: s.tags.filter((t) => t !== name) } : s))
    );
  }

  async function revealSample(id: number) {
    // Browsers can't originate a real file drag (Cubase and most native apps
    // don't accept the "virtual file" drag Chrome's DownloadURL produces), so
    // this opens Explorer with the file pre-selected — dragging from there is
    // a real OS-level drag and works fine.
    await fetch(`/api/samples/${id}/reveal`, { method: "POST" });
  }

  const play = useCallback(
    async (sample: Sample) => {
      setSelectedId(sample.id);
      if (playingId === sample.id) {
        audioEngine.stop();
        setPlayingId(null);
        return;
      }
      setPlayingId(sample.id);
      try {
        await audioEngine.play(sample.id);
      } catch {
        setPlayingId(null);
      }
    },
    [playingId]
  );

  useEffect(() => {
    audioEngine.setOnPlaybackEnd((id) => {
      setPlayingId((current) => (current === id ? null : current));
    });
  }, []);

  const containerRef = useRef<HTMLDivElement>(null);

  // Keyboard nav: arrow keys move selection, space previews — this is the
  // single highest-value interaction for browsing one-shots fast.
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      const target = e.target as HTMLElement;
      if (["INPUT", "TEXTAREA"].includes(target.tagName)) return;

      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        const idx = samples.findIndex((s) => s.id === selectedId);
        const nextIdx =
          e.key === "ArrowDown" ? Math.min(idx + 1, samples.length - 1) : Math.max(idx - 1, 0);
        const next = samples[nextIdx === -1 ? 0 : nextIdx];
        if (next) setSelectedId(next.id);
      } else if (e.key === " ") {
        e.preventDefault();
        const current = samples.find((s) => s.id === selectedId);
        if (current) play(current);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [samples, selectedId, play]);

  return (
    <div className="flex h-screen w-full overflow-hidden text-text" ref={containerRef}>
      <Sidebar
        roots={roots}
        selectedRootId={selectedRootId}
        onSelectRoot={setSelectedRootId}
        folderTree={folderTree}
        selectedFolderPath={selectedFolderPath}
        onSelectFolder={setSelectedFolderPath}
        onAddRoot={() => setShowBrowseModal(true)}
        onDeleteRoot={handleDeleteRoot}
        onScanRoot={triggerScan}
        scanStatus={scanStatus}
      />

      <div className="flex-1 min-w-0 flex flex-col">
        <FilterBar filters={filters} onChange={setFilters} resultCount={samples.length} />
        {scanStatus?.status === "scanning" && (
          <div className="px-4 py-1.5 text-xs text-accent-amber bg-accent-amber/10 border-b border-border">
            Scanning… {scanStatus.progress ? `${scanStatus.progress.scanned} files processed` : "starting"}
          </div>
        )}
        <ResultsList
          samples={samples}
          selectedId={selectedId}
          playingId={playingId}
          onSelect={(s) => {
            setSelectedId(s.id);
            play(s);
          }}
          onToggleFavorite={toggleFavorite}
          onReveal={revealSample}
        />
      </div>

      <DetailPanel
        sample={selectedSample}
        onPatch={patchSample}
        onAddTag={addTag}
        onRemoveTag={removeTag}
        onPlay={play}
        onReveal={revealSample}
        isPlaying={selectedSample !== null && playingId === selectedSample.id}
      />

      {showBrowseModal && (
        <FolderBrowseModal onClose={() => setShowBrowseModal(false)} onSelect={handleAddRoot} />
      )}
    </div>
  );
}
