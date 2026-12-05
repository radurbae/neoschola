import { mkdirSync, readFileSync, unlinkSync, writeFileSync, existsSync, openSync, closeSync, fstatSync, readSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import type { Database } from "bun:sqlite";
import {
  ALLOWED_ATTACHMENT_MIME_TYPES,
  type AllowedAttachmentMimeType,
} from "@neoschola/shared";

const MIME_EXTENSIONS: Record<AllowedAttachmentMimeType, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "application/pdf": "pdf",
};

export function extensionForAttachmentMime(mimeType: string): string {
  return MIME_EXTENSIONS[mimeType as AllowedAttachmentMimeType] ?? "bin";
}

export function resolveUploadDir(db: Database, explicitDir?: string): string {
  if (explicitDir && explicitDir.trim()) {
    return path.resolve(explicitDir.trim());
  }
  const envDir = process.env.UPLOAD_DIR?.trim();
  if (envDir) {
    return path.resolve(envDir);
  }
  const dbFilename = db.filename?.trim();
  if (!dbFilename || dbFilename === ":memory:") {
    return path.join(tmpdir(), "neoschola-uploads");
  }
  return path.join(path.dirname(path.resolve(dbFilename)), "uploads");
}

export function detectMimeFromMagicBytes(
  bytes: Uint8Array
): AllowedAttachmentMimeType | null {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return "image/jpeg";
  }

  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return "image/png";
  }

  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return "image/webp";
  }

  if (
    bytes.length >= 5 &&
    bytes[0] === 0x25 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x44 &&
    bytes[3] === 0x46 &&
    bytes[4] === 0x2d
  ) {
    return "application/pdf";
  }

  return null;
}

export function isSupportedAttachmentMime(
  mime: string
): mime is AllowedAttachmentMimeType {
  return (ALLOWED_ATTACHMENT_MIME_TYPES as readonly string[]).includes(mime);
}

/**
 * Strips EXIF/XMP/IPTC/comment metadata segments from JPEG/PNG/WebP images
 * so sensitive GPS/device metadata is never stored or leaked (UU PDP).
 */
export function sanitizeImageMetadata(
  bytes: Uint8Array,
  mimeType: AllowedAttachmentMimeType
): Uint8Array {
  if (mimeType === "image/jpeg") {
    return stripJpegMetadata(bytes);
  }
  if (mimeType === "image/png") {
    return stripPngMetadata(bytes);
  }
  if (mimeType === "image/webp") {
    return stripWebpMetadata(bytes);
  }
  return bytes;
}

function stripJpegMetadata(bytes: Uint8Array): Uint8Array {
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) {
    return bytes;
  }

  const out: Uint8Array[] = [bytes.subarray(0, 2)];
  let pos = 2;

  while (pos + 1 < bytes.length) {
    if (bytes[pos] !== 0xff) {
      out.push(bytes.subarray(pos));
      break;
    }

    // Skip fill bytes 0xFF
    while (pos + 1 < bytes.length && bytes[pos + 1] === 0xff) {
      pos += 1;
    }
    if (pos + 1 >= bytes.length) break;

    const marker = bytes[pos + 1];

    // EOI or standalone markers (RST0..RST7, TEM)
    if (marker === 0xd9 || marker === 0x00 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      out.push(bytes.subarray(pos, pos + 2));
      pos += 2;
      if (marker === 0xd9) break;
      continue;
    }

    // Start of Scan: copy entropy-coded scan data through end of file
    if (marker === 0xda) {
      out.push(bytes.subarray(pos));
      break;
    }

    if (pos + 3 >= bytes.length) {
      out.push(bytes.subarray(pos));
      break;
    }

    const segLength = (bytes[pos + 2] << 8) | bytes[pos + 3];
    if (segLength < 2 || pos + 2 + segLength > bytes.length) {
      out.push(bytes.subarray(pos));
      break;
    }

    // Strip APP1 (EXIF/XMP/GPS), APP12, APP13 (IPTC), COM; keep APP0 (JFIF) & APP14 (Adobe color)
    const shouldStrip =
      marker === 0xe1 ||
      marker === 0xec ||
      marker === 0xed ||
      marker === 0xfe;

    if (!shouldStrip) {
      out.push(bytes.subarray(pos, pos + 2 + segLength));
    }

    pos += 2 + segLength;
  }

  const totalLen = out.reduce((acc, chunk) => acc + chunk.length, 0);
  const result = new Uint8Array(totalLen);
  let offset = 0;
  for (const chunk of out) {
    result.set(chunk, offset);
    offset += chunk.length;
  }
  return result;
}

function stripPngMetadata(bytes: Uint8Array): Uint8Array {
  if (bytes.length < 8) return bytes;

  const out: Uint8Array[] = [bytes.subarray(0, 8)];
  let pos = 8;

  while (pos + 12 <= bytes.length) {
    const length =
      ((bytes[pos] << 24) |
        (bytes[pos + 1] << 16) |
        (bytes[pos + 2] << 8) |
        bytes[pos + 3]) >>>
      0;
    const chunkEnd = pos + 12 + length;
    if (chunkEnd > bytes.length) {
      out.push(bytes.subarray(pos));
      break;
    }

    const type = String.fromCharCode(
      bytes[pos + 4],
      bytes[pos + 5],
      bytes[pos + 6],
      bytes[pos + 7]
    );

    if (type !== "eXIf" && type !== "tEXt" && type !== "zTXt" && type !== "iTXt") {
      out.push(bytes.subarray(pos, chunkEnd));
    }

    pos = chunkEnd;
    if (type === "IEND") break;
  }

  const totalLen = out.reduce((acc, chunk) => acc + chunk.length, 0);
  const result = new Uint8Array(totalLen);
  let offset = 0;
  for (const chunk of out) {
    result.set(chunk, offset);
    offset += chunk.length;
  }
  return result;
}

function stripWebpMetadata(bytes: Uint8Array): Uint8Array {
  if (bytes.length < 12) return bytes;

  const chunks: Uint8Array[] = [];
  let pos = 12;

  while (pos + 8 <= bytes.length) {
    const fourcc = String.fromCharCode(
      bytes[pos],
      bytes[pos + 1],
      bytes[pos + 2],
      bytes[pos + 3]
    );
    const size =
      (bytes[pos + 4] |
        (bytes[pos + 5] << 8) |
        (bytes[pos + 6] << 16) |
        (bytes[pos + 7] << 24)) >>>
      0;
    const paddedSize = size + (size % 2);
    const end = pos + 8 + paddedSize;
    if (end > bytes.length) {
      return bytes;
    }
    if (fourcc !== "EXIF" && fourcc !== "XMP ") {
      if (fourcc === "VP8X" && size >= 1 && pos + 8 < end) {
        const chunkCopy = new Uint8Array(bytes.subarray(pos, end));
        // Clear EXIF (0x08) and XMP (0x04) metadata flags in VP8X extended header
        chunkCopy[8] &= ~(0x08 | 0x04);
        chunks.push(chunkCopy);
      } else {
        chunks.push(bytes.subarray(pos, end));
      }
    }
    pos = end;
  }

  const payloadSize = chunks.reduce((acc, c) => acc + c.length, 0);
  const riffSize = 4 + payloadSize;
  const result = new Uint8Array(12 + payloadSize);
  result.set(bytes.subarray(0, 12), 0);
  result[4] = riffSize & 0xff;
  result[5] = (riffSize >>> 8) & 0xff;
  result[6] = (riffSize >>> 16) & 0xff;
  result[7] = (riffSize >>> 24) & 0xff;
  let offset = 12;
  for (const chunk of chunks) {
    result.set(chunk, offset);
    offset += chunk.length;
  }
  return result;
}

function assertSafeStorageKey(uploadDir: string, storageKey: string): string {
  const safeBase = path.basename(storageKey);
  if (!safeBase || safeBase !== storageKey || storageKey.includes("..")) {
    throw new Error("INVALID_STORAGE_KEY");
  }
  const resolvedDir = path.resolve(uploadDir);
  const fullPath = path.resolve(resolvedDir, safeBase);
  if (!fullPath.startsWith(resolvedDir + path.sep)) {
    throw new Error("INVALID_STORAGE_KEY");
  }
  return fullPath;
}

export function saveAttachmentFile(
  uploadDir: string,
  storageKey: string,
  bytes: Uint8Array
): void {
  mkdirSync(uploadDir, { recursive: true });
  const fullPath = assertSafeStorageKey(uploadDir, storageKey);
  writeFileSync(fullPath, bytes);
}

export function readAttachmentFile(
  uploadDir: string,
  storageKey: string
): Uint8Array | null {
  const fullPath = assertSafeStorageKey(uploadDir, storageKey);
  if (!existsSync(fullPath)) return null;
  return new Uint8Array(readFileSync(fullPath));
}

export function readAttachmentFileBounded(uploadDir: string, storageKey: string, maxBytes: number): Uint8Array | null {
  const fullPath = assertSafeStorageKey(uploadDir, storageKey);
  let fd: number;
  try { fd = openSync(fullPath, "r"); } catch { return null; }
  try {
    const stat = fstatSync(fd);
    if (!stat.isFile() || stat.size > maxBytes) throw new Error("EXPORT_TOO_LARGE");
    const bytes = new Uint8Array(stat.size);
    let offset = 0;
    while (offset < bytes.length) {
      const count = readSync(fd, bytes, offset, bytes.length - offset, offset);
      if (!count) throw new Error("EXPORT_ATTACHMENT_MISSING");
      offset += count;
    }
    if (fstatSync(fd).size !== stat.size) throw new Error("EXPORT_ATTACHMENT_MISSING");
    return bytes;
  } finally { closeSync(fd); }
}

export function deleteAttachmentFile(
  uploadDir: string,
  storageKey: string
): void {
  try {
    const fullPath = assertSafeStorageKey(uploadDir, storageKey);
    if (existsSync(fullPath)) {
      unlinkSync(fullPath);
    }
  } catch {
    // Abaikan error saat cleanup file lama agar tidak menggagalkan transaksi utama
  }
}
