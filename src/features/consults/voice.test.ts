import { describe, expect, it } from "vitest";
import {
  nextSpeed,
  pickVoiceType,
  recordingOutcome,
  VOICE_RECORD_TYPES,
  voiceDuration,
  voiceFile,
} from "./voice";

describe("pickVoiceType", () => {
  it("prefers AAC in MP4 (plays on every phone)", () => {
    expect(pickVoiceType(() => true)).toBe("audio/mp4;codecs=mp4a.40.2");
  });

  it("falls back to Opus in WebM (Chrome on Android, Firefox)", () => {
    const chrome = new Set(["audio/webm;codecs=opus", "audio/webm"]);
    expect(pickVoiceType((t) => chrome.has(t))).toBe("audio/webm;codecs=opus");
  });

  it("is null when nothing can be recorded, and skips types that throw", () => {
    expect(pickVoiceType(() => false)).toBeNull();
    expect(
      pickVoiceType((t) => {
        if (t.includes("mp4a")) throw new Error("odd type");
        return t === "audio/ogg;codecs=opus";
      }),
    ).toBe("audio/ogg;codecs=opus");
  });
});

describe("voiceFile", () => {
  it("drops codec details so storage accepts the type", () => {
    expect(voiceFile("audio/webm;codecs=opus")).toEqual({ type: "audio/webm", name: "voice.webm" });
    expect(voiceFile("audio/mp4;codecs=mp4a.40.2")).toEqual({ type: "audio/mp4", name: "voice.m4a" });
    expect(voiceFile("audio/ogg;codecs=opus")).toEqual({ type: "audio/ogg", name: "voice.ogg" });
    expect(voiceFile("")).toEqual({ type: "audio/webm", name: "voice.webm" });
  });

  it("only makes the types the voice upload accepts (uploads/kinds.ts VOICE_TYPES)", () => {
    const allowed = ["audio/mp4", "audio/webm", "audio/ogg"];
    for (const t of VOICE_RECORD_TYPES) expect(allowed).toContain(voiceFile(t).type);
  });
});

describe("recordingOutcome", () => {
  const limits = { minSeconds: 1, maxSeconds: 120 };

  it("drops a tap by mistake", () => {
    expect(recordingOutcome(400, limits)).toEqual({ keep: false });
    expect(recordingOutcome(Number.NaN, limits)).toEqual({ keep: false });
  });

  it("keeps the rest, never longer than the limit", () => {
    expect(recordingOutcome(12_345.6, limits)).toEqual({ keep: true, ms: 12_346 });
    expect(recordingOutcome(121_500, limits)).toEqual({ keep: true, ms: 120_000 });
  });
});

describe("voiceDuration", () => {
  it("uses the file's length when known, else the recorded one", () => {
    expect(voiceDuration(12.5, 13_000)).toBe(12.5);
    expect(voiceDuration(Number.POSITIVE_INFINITY, 13_000)).toBe(13);
    expect(voiceDuration(Number.NaN, 4_000)).toBe(4);
    expect(voiceDuration(0, -5)).toBe(0);
  });
});

describe("nextSpeed", () => {
  it("steps 1× → 1.5× → 2× → 1×", () => {
    expect(nextSpeed(1)).toBe(1.5);
    expect(nextSpeed(1.5)).toBe(2);
    expect(nextSpeed(2)).toBe(1);
  });
});
