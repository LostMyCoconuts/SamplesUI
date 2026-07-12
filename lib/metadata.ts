import { parseFile } from "music-metadata";

export type ExtractedMetadata = {
  duration_sec: number | null;
  sample_rate: number | null;
  channels: number | null;
  bit_depth: number | null;
  meta_bpm: number | null;
  meta_key: string | null;
  meta_artist: string | null;
  meta_genre: string | null;
  meta_description: string | null;
};

const TOKEN_KEY = /^[A-G](#|b)?(maj|major|min|minor|m)?$/i;
const TOKEN_BPM_SUFFIXED = /^(\d{2,3})bpm$/i;
const TOKEN_BPM_BARE = /^\d{2,3}$/;

// Sample packs lean on filename conventions (e.g. "Bass Loop_01_B_135.wav")
// far more than embedded tags, so fall back to parsing bpm/key out of
// underscore/hyphen/space-delimited tokens when metadata is empty.
// Note: `\b` regex word boundaries don't treat "_" as a delimiter (it's a
// \w character), so naive whole-string regex matching misses "_B_135" style
// names entirely — tokenizing on delimiters first avoids that trap.
function inferFromName(name: string): { bpm: number | null; key: string | null } {
  const withoutExt = name.replace(/\.[^.]+$/, "");
  const tokens = withoutExt.split(/[\s_\-.]+/).filter(Boolean);

  let bpm: number | null = null;
  let key: string | null = null;

  for (const token of tokens) {
    const suffixed = token.match(TOKEN_BPM_SUFFIXED);
    if (suffixed) {
      bpm = Number(suffixed[1]);
      break;
    }
  }
  if (bpm === null) {
    for (const token of tokens) {
      if (TOKEN_BPM_BARE.test(token)) {
        const n = Number(token);
        if (n >= 60 && n <= 200) {
          bpm = n;
          break;
        }
      }
    }
  }

  for (const token of tokens) {
    if (TOKEN_KEY.test(token)) {
      key = token;
      break;
    }
  }

  return { bpm, key };
}

export async function extractMetadata(
  absPath: string,
  filenameForFallback: string
): Promise<ExtractedMetadata> {
  const base: ExtractedMetadata = {
    duration_sec: null,
    sample_rate: null,
    channels: null,
    bit_depth: null,
    meta_bpm: null,
    meta_key: null,
    meta_artist: null,
    meta_genre: null,
    meta_description: null,
  };

  try {
    const parsed = await parseFile(absPath, { duration: true, skipCovers: true });
    const { format, common, native } = parsed;

    base.duration_sec = format.duration ?? null;
    base.sample_rate = format.sampleRate ?? null;
    base.channels = format.numberOfChannels ?? null;
    base.bit_depth = format.bitsPerSample ?? null;
    base.meta_artist = common.artist ?? null;
    base.meta_genre = common.genre?.[0] ?? null;
    base.meta_description = common.comment?.[0]?.text ?? common.description?.[0] ?? null;

    // BWF/iXML/ID3 tag names vary by tool that wrote them (Soundminer, Basehead,
    // Native Instruments, etc.) — scan all native tag frames for common
    // bpm/key field names before falling back to filename inference.
    for (const tagList of Object.values(native)) {
      for (const tag of tagList) {
        const id = tag.id?.toLowerCase?.() ?? "";
        const value = tag.value;
        if (base.meta_bpm === null && /bpm|tempo/.test(id)) {
          const n = parseFloat(String(value));
          if (!Number.isNaN(n)) base.meta_bpm = n;
        }
        if (base.meta_key === null && /(^|_)key$|initialkey|musicalkey/.test(id)) {
          if (typeof value === "string" && value.trim()) base.meta_key = value.trim();
        }
      }
    }
  } catch {
    // Unreadable/corrupt file, or format music-metadata can't parse — index it
    // anyway with filename-derived data, don't block the scan on one bad file.
  }

  if (base.meta_bpm === null || base.meta_key === null) {
    const inferred = inferFromName(filenameForFallback);
    if (base.meta_bpm === null) base.meta_bpm = inferred.bpm;
    if (base.meta_key === null) base.meta_key = inferred.key;
  }

  return base;
}
