/**
 * Voice messages: pure helpers for recording and playback (no React, unit-tested).
 * Recording uses the browser's own MediaRecorder, so no library and no paid
 * service; the file goes to the private bucket like a chat photo.
 */

/**
 * What to record in, best first. AAC in MP4 plays on every phone (iPhone
 * included), so it wins wherever it can be recorded (Safari, newer Chrome);
 * otherwise Opus in WebM (Chrome on Android, Firefox), then whatever is left.
 */
export const VOICE_RECORD_TYPES = [
  "audio/mp4;codecs=mp4a.40.2",
  "audio/webm;codecs=opus",
  "audio/mp4",
  "audio/webm",
  "audio/ogg;codecs=opus",
] as const;

/** The first type this browser can record, or null (no MediaRecorder support for any). */
export function pickVoiceType(canRecord: (type: string) => boolean): string | null {
  for (const type of VOICE_RECORD_TYPES) {
    try {
      if (canRecord(type)) return type;
    } catch {
      // Some browsers throw for an odd type string: try the next one.
    }
  }
  return null;
}

/** Speech at this rate stays clear and keeps a minute near 180 KB (slow mobile data). */
export const VOICE_BITS_PER_SECOND = 24_000;

/** The file's type and name without codec details ("audio/webm;codecs=opus" → audio/webm, voice.webm). */
export function voiceFile(recordedType: string): { type: string; name: string } {
  const type = recordedType.split(";")[0]?.trim().toLowerCase() || "audio/webm";
  const ext = type === "audio/mp4" ? "m4a" : type === "audio/ogg" ? "ogg" : "webm";
  return { type, name: `voice.${ext}` };
}

/** What happens to a finished recording of `ms`: too short to keep, or kept (at most the limit). */
export function recordingOutcome(
  ms: number,
  limits: { minSeconds: number; maxSeconds: number },
): { keep: false } | { keep: true; ms: number } {
  if (!Number.isFinite(ms) || ms < limits.minSeconds * 1000) return { keep: false };
  return { keep: true, ms: Math.min(Math.round(ms), limits.maxSeconds * 1000) };
}

/**
 * The length to show: the file's own when the browser knows it, else the one
 * we measured while recording (Chrome's WebM recordings report Infinity).
 */
export function voiceDuration(mediaSeconds: number, recordedMs: number): number {
  return Number.isFinite(mediaSeconds) && mediaSeconds > 0 ? mediaSeconds : Math.max(0, recordedMs / 1000);
}

/** Playback speeds offered, in order; the button steps through them. */
export const VOICE_SPEEDS = [1, 1.5, 2] as const;
export type VoiceSpeed = (typeof VOICE_SPEEDS)[number];

export function nextSpeed(current: VoiceSpeed): VoiceSpeed {
  const i = VOICE_SPEEDS.indexOf(current);
  return VOICE_SPEEDS[(i + 1) % VOICE_SPEEDS.length] ?? 1;
}
