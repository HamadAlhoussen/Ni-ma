// Batch images are stored outside the public web root; bytes are checked, not
// the client's file name or content type.
import { randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { HttpError } from "../lib/http-error";

function findRoot(): string {
  let dir = process.cwd();
  while (!existsSync(path.join(dir, "pnpm-workspace.yaml")) && path.dirname(dir) !== dir) dir = path.dirname(dir);
  return dir;
}

export const UPLOAD_DIR = path.resolve(findRoot(), process.env.UPLOAD_DIR || "var/uploads");

function extensionOf(b: Buffer): string | null {
  if (b.length > 12 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "jpg";
  if (b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "png";
  if (b.toString("ascii", 0, 4) === "RIFF" && b.toString("ascii", 8, 12) === "WEBP") return "webp";
  return null;
}

/** The reference carries the donor id so one donor cannot attach another's file. */
const REF = /^batches\/(\d+)-[0-9a-f-]{36}\.(jpg|png|webp)$/;

export async function storeBatchImage(donorId: number, bytes: Buffer): Promise<string> {
  const extension = extensionOf(bytes);
  if (!extension) throw new HttpError(400, "الملف ليس صورة JPEG أو PNG أو WebP صالحة.");
  const ref = `batches/${donorId}-${randomUUID()}.${extension}`;
  await mkdir(path.join(UPLOAD_DIR, "batches"), { recursive: true });
  await writeFile(path.join(UPLOAD_DIR, ref), bytes, { flag: "wx" });
  return ref;
}

export function ownedImage(donorId: number, ref: string): string {
  const match = REF.exec(ref);
  if (!match || Number(match[1]) !== donorId || !existsSync(path.join(UPLOAD_DIR, ref))) {
    throw new HttpError(400, "صورة الدفعة غير صالحة. أعد رفعها.");
  }
  return `uploads/${ref}`;
}

export function imagePath(stored: string): string | null {
  const ref = stored.replace(/^uploads\//, "");
  return stored.startsWith("uploads/") && REF.test(ref) ? path.join(UPLOAD_DIR, ref) : null;
}
