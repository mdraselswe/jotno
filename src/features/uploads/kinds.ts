/**
 * What can be uploaded, where it goes, and who may use the path afterwards.
 * Paths are `<kind>/<userId>/<random>.<ext>`: a save action accepts a path
 * only if it starts with the viewer's own prefix (see ownsUpload).
 */
import { business } from "@/config";

const IMAGES = ["image/jpeg", "image/png", "image/webp"] as const;
/** What browsers record: AAC in MP4 (Safari, some Chrome), Opus in WebM (Chrome, Firefox) or Ogg. */
export const VOICE_TYPES = ["audio/mp4", "audio/webm", "audio/ogg"] as const;

export const UPLOAD_KINDS = {
  pet: { bucket: "media", types: IMAGES },
  avatar: { bucket: "media", types: IMAGES },
  vetPhoto: { bucket: "media", types: IMAGES },
  question: { bucket: "media", types: IMAGES },
  product: { bucket: "media", types: IMAGES },
  adoption: { bucket: "media", types: IMAGES },
  vetDoc: { bucket: "private", types: [...IMAGES, "application/pdf"] },
  chat: { bucket: "private", types: IMAGES },
  chatVoice: { bucket: "private", types: VOICE_TYPES, maxMb: business.consult.voice.maxMb },
} as const satisfies Record<
  string,
  { bucket: "media" | "private"; types: readonly string[]; maxMb?: number }
>;

export type UploadKind = keyof typeof UPLOAD_KINDS;

const EXT: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "application/pdf": "pdf",
  "audio/mp4": "m4a",
  "audio/webm": "webm",
  "audio/ogg": "ogg",
};

/** The file's type without parameters ("audio/webm;codecs=opus" → "audio/webm"). */
export const baseType = (type: string) => type.split(";")[0]?.trim().toLowerCase() ?? "";

export const extFor = (type: string) => EXT[baseType(type)] ?? null;

/**
 * Was this path created for this user and kind, with a file type the kind
 * allows? (Never trust a path from the browser otherwise.)
 */
export function ownsUpload(path: string | null | undefined, kind: UploadKind, userId: string): boolean {
  if (!path) return false;
  const exts = UPLOAD_KINDS[kind].types.map((t) => EXT[t]).join("|");
  return new RegExp(String.raw`^${kind}/${userId}/[a-z0-9-]+\.(${exts})$`).test(path);
}
