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

export interface UploadSpec {
  bucket: "media" | "private";
  types: readonly string[];
  maxMb?: number;
}

/**
 * The rules for a kind the browser sent, or null for anything else.
 * `Object.hasOwn`, so "constructor" or "__proto__" never reach the object's prototype.
 */
export function uploadSpec(kind: string): UploadSpec | null {
  return Object.hasOwn(UPLOAD_KINDS, kind) ? UPLOAD_KINDS[kind as UploadKind] : null;
}

/** Largest file a kind accepts, in bytes: the kind's own limit or its bucket's (5 MB media, 10 MB private). */
export function maxUploadBytes(spec: UploadSpec, bucketMaxBytes: number): number {
  return Math.min(bucketMaxBytes, (spec.maxMb ?? Infinity) * 1024 * 1024);
}

/**
 * Does a stored file match what its kind allows? The browser uploads with a
 * signed URL after declaring a type and size, so check the file storage
 * actually holds before using it.
 */
export function storedFileFits(
  spec: UploadSpec,
  bucketMaxBytes: number,
  file: { size: number; contentType: string },
): boolean {
  return (
    file.size > 0 &&
    file.size <= maxUploadBytes(spec, bucketMaxBytes) &&
    spec.types.includes(baseType(file.contentType))
  );
}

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
  const spec = uploadSpec(kind);
  if (!path || !spec) return false;
  const exts = spec.types.map((t) => EXT[t]).join("|");
  return new RegExp(String.raw`^${kind}/${userId}/[a-z0-9-]+\.(${exts})$`).test(path);
}
