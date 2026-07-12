// Web Audio playback with an LRU decoded-buffer cache, so re-clicking a
// recently played sample is instant (no re-fetch/re-decode). <audio> elements
// are avoided for the one-shot preview path per spec — their load/decode
// latency is noticeable when clicking through a folder of one-shots fast.

const MAX_CACHE_BYTES = 200 * 1024 * 1024;

type CacheEntry = {
  buffer: AudioBuffer;
  bytes: number;
};

class AudioEngine {
  private ctx: AudioContext | null = null;
  private cache = new Map<number, CacheEntry>(); // insertion order == LRU order
  private cacheBytes = 0;
  private currentSource: AudioBufferSourceNode | null = null;
  private currentSampleId: number | null = null;
  private inFlight = new Map<number, Promise<AudioBuffer>>();
  private onPlaybackEnd: ((sampleId: number) => void) | null = null;

  private getContext(): AudioContext {
    if (!this.ctx) {
      this.ctx = new AudioContext();
    }
    if (this.ctx.state === "suspended") {
      this.ctx.resume();
    }
    return this.ctx;
  }

  setOnPlaybackEnd(cb: (sampleId: number) => void) {
    this.onPlaybackEnd = cb;
  }

  private touch(id: number, entry: CacheEntry) {
    this.cache.delete(id);
    this.cache.set(id, entry);
  }

  private evictIfNeeded() {
    while (this.cacheBytes > MAX_CACHE_BYTES && this.cache.size > 0) {
      const oldestId = this.cache.keys().next().value as number;
      const entry = this.cache.get(oldestId)!;
      this.cache.delete(oldestId);
      this.cacheBytes -= entry.bytes;
    }
  }

  private async decode(sampleId: number): Promise<AudioBuffer> {
    const cached = this.cache.get(sampleId);
    if (cached) {
      this.touch(sampleId, cached);
      return cached.buffer;
    }

    const existing = this.inFlight.get(sampleId);
    if (existing) return existing;

    const promise = (async () => {
      const res = await fetch(`/api/samples/${sampleId}/audio`);
      if (!res.ok) throw new Error(`Failed to fetch audio (${res.status})`);
      const arrayBuffer = await res.arrayBuffer();
      const ctx = this.getContext();
      const buffer = await ctx.decodeAudioData(arrayBuffer.slice(0));
      const entry: CacheEntry = { buffer, bytes: arrayBuffer.byteLength };
      this.cache.set(sampleId, entry);
      this.cacheBytes += entry.bytes;
      this.evictIfNeeded();
      return buffer;
    })();

    this.inFlight.set(sampleId, promise);
    try {
      return await promise;
    } finally {
      this.inFlight.delete(sampleId);
    }
  }

  // Pre-warms the cache for likely-next samples without playing them.
  prefetch(sampleId: number) {
    if (this.cache.has(sampleId) || this.inFlight.has(sampleId)) return;
    this.decode(sampleId).catch(() => {});
  }

  async play(sampleId: number): Promise<void> {
    this.stop();
    const buffer = await this.decode(sampleId);

    const ctx = this.getContext();
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(ctx.destination);
    source.onended = () => {
      if (this.currentSource === source) {
        this.currentSource = null;
        const finishedId = this.currentSampleId;
        this.currentSampleId = null;
        if (finishedId !== null) this.onPlaybackEnd?.(finishedId);
      }
    };
    source.start(0);

    this.currentSource = source;
    this.currentSampleId = sampleId;
  }

  stop() {
    if (this.currentSource) {
      try {
        this.currentSource.onended = null;
        this.currentSource.stop();
      } catch {
        // already stopped
      }
      this.currentSource = null;
      this.currentSampleId = null;
    }
  }

  isPlaying(sampleId: number): boolean {
    return this.currentSampleId === sampleId;
  }

  getDurationSec(sampleId: number): number | null {
    return this.cache.get(sampleId)?.buffer.duration ?? null;
  }
}

export const audioEngine = new AudioEngine();
