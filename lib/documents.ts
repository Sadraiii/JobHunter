import { createHash, randomUUID } from "node:crypto";
import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { cleanText } from "./text";

export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

const PDF = "application/pdf";
const DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

function storageDir() {
  return path.resolve(/*turbopackIgnore: true*/ process.env.STORAGE_DIR ?? "./storage");
}

/** Validates by content (magic bytes), not by the file name or browser-supplied type. */
export function sniffType(buf: Buffer): "pdf" | "docx" | null {
  if (buf.subarray(0, 5).toString("latin1") === "%PDF-") return "pdf";
  if (buf[0] === 0x50 && buf[1] === 0x4b && buf[2] === 0x03 && buf[3] === 0x04) {
    // A DOCX is a zip containing word/document.xml.
    if (buf.includes(Buffer.from("word/"))) return "docx";
  }
  return null;
}

export async function storeFile(buf: Buffer) {
  const type = sniffType(buf);
  if (!type) throw new Error("Only PDF and Word (.docx) files are supported.");
  if (buf.byteLength > MAX_UPLOAD_BYTES) throw new Error("The file is larger than 10 MB.");
  const dir = storageDir();
  await mkdir(dir, { recursive: true, mode: 0o700 });
  const storageKey = `${randomUUID()}.${type}`;
  await writeFile(/*turbopackIgnore: true*/ path.join(dir, storageKey), buf, { mode: 0o600 });
  return {
    storageKey,
    mimeType: type === "pdf" ? PDF : DOCX,
    sha256: createHash("sha256").update(buf).digest("hex"),
    type,
  };
}

function safePath(storageKey: string) {
  if (!/^[0-9a-f-]{36}\.(pdf|docx)$/.test(storageKey)) throw new Error("Invalid storage key");
  return path.join(/*turbopackIgnore: true*/ storageDir(), storageKey);
}

export async function readStoredFile(storageKey: string) {
  return readFile(/*turbopackIgnore: true*/ safePath(storageKey));
}

export async function deleteStoredFile(storageKey: string) {
  await unlink(/*turbopackIgnore: true*/ safePath(storageKey)).catch(() => undefined);
}

export async function extractText(buf: Buffer, type: "pdf" | "docx"): Promise<string> {
  if (type === "pdf") {
    const { extractText, getDocumentProxy } = await import("unpdf");
    const pdf = await getDocumentProxy(new Uint8Array(buf));
    const { text } = await extractText(pdf, { mergePages: true });
    return cleanText(Array.isArray(text) ? text.join("\n") : text);
  }
  const mammoth = await import("mammoth");
  const { value } = await mammoth.extractRawText({ buffer: buf });
  return cleanText(value);
}
