// Shared between the audio-serving route (server) and the drag-out handler
// (client), so the MIME type used in the `DownloadURL` drag payload always
// matches the Content-Type actually served for that file.
export const AUDIO_MIME_TYPES: Record<string, string> = {
  ".wav": "audio/wav",
  ".aiff": "audio/aiff",
  ".aif": "audio/aiff",
  ".mp3": "audio/mpeg",
  ".flac": "audio/flac",
};

export function getAudioMimeType(extension: string): string {
  return AUDIO_MIME_TYPES[extension] ?? "application/octet-stream";
}
