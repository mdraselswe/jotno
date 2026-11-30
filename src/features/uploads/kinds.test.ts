import { describe, expect, it } from "vitest";
import { business } from "@/config";
import { extFor, ownsUpload, UPLOAD_KINDS, VOICE_TYPES } from "./kinds";

const me = "6f1c3a52-1111-4222-8333-944455556666";

describe("ownsUpload", () => {
  it("accepts the viewer's own path", () => {
    expect(ownsUpload(`pet/${me}/abc-123.webp`, "pet", me)).toBe(true);
  });
  it("rejects another kind, user or a traversal", () => {
    expect(ownsUpload(`avatar/${me}/a.webp`, "pet", me)).toBe(false);
    expect(ownsUpload(`pet/someone-else/a.webp`, "pet", me)).toBe(false);
    expect(ownsUpload(`pet/${me}/../x.webp`, "pet", me)).toBe(false);
    expect(ownsUpload(null, "pet", me)).toBe(false);
    // The dot before the extension is literal, not "any character".
    expect(ownsUpload(`pet/${me}/abcxwebp`, "pet", me)).toBe(false);
  });
});

describe("extFor", () => {
  it("maps known types only", () => {
    expect(extFor("image/webp")).toBe("webp");
    expect(extFor("text/html")).toBeNull();
  });
});

describe("voice uploads", () => {
  it("accepts the viewer's own voice file, never a photo path or another kind", () => {
    expect(ownsUpload(`chatVoice/${me}/abc-1.webm`, "chatVoice", me)).toBe(true);
    expect(ownsUpload(`chatVoice/${me}/abc-1.m4a`, "chatVoice", me)).toBe(true);
    expect(ownsUpload(`chatVoice/${me}/abc-1.webp`, "chatVoice", me)).toBe(false);
    expect(ownsUpload(`chat/${me}/abc-1.webm`, "chat", me)).toBe(false);
    expect(ownsUpload(`chat/${me}/abc-1.webm`, "chatVoice", me)).toBe(false);
  });

  it("knows the recorded types, codec details or not", () => {
    // consults/voice.ts records into exactly these.
    expect([...VOICE_TYPES]).toEqual(["audio/mp4", "audio/webm", "audio/ogg"]);
    expect(extFor("audio/webm;codecs=opus")).toBe("webm");
    expect(extFor("audio/mp4")).toBe("m4a");
    expect(extFor("audio/ogg")).toBe("ogg");
  });

  it("caps a voice file well under the bucket's limit", () => {
    expect(UPLOAD_KINDS.chatVoice.maxMb).toBe(business.consult.voice.maxMb);
    expect(UPLOAD_KINDS.chatVoice.maxMb).toBeLessThanOrEqual(10);
  });
});
