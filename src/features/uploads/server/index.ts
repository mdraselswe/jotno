import "server-only";
import { storage } from "@/infrastructure/storage";
import { storedFileFits, UPLOAD_KINDS, type UploadKind } from "../kinds";

export { ownsUpload } from "../kinds";

/**
 * Does the file at this path really have a type and size its kind allows?
 * The browser declared both to get the upload URL; this checks what it then
 * stored. A file that doesn't fit is deleted.
 */
export async function storedUploadFits(kind: UploadKind, path: string): Promise<boolean> {
  const spec = UPLOAD_KINDS[kind];
  const file = await storage.stat(spec.bucket, path);
  if (!file) return false;
  if (storedFileFits(spec, storage.maxBytes(spec.bucket), file)) return true;
  await storage.remove(spec.bucket, [path]);
  return false;
}
