import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { processUploadedImageMiddleware } from "./image-middleware";
import type { AssetCategory, StoredAssetMime } from "./types";

export type AllowedImageMime = StoredAssetMime;

const PUBLIC_ROOT = path.join(process.cwd(), "public");
const UPLOADS_DIR = path.join(PUBLIC_ROOT, "uploads");
const GENERATIONS_DIR = path.join(PUBLIC_ROOT, "generations");

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

export function detectImageMimeFromBuffer(
  buffer: Buffer
): AllowedImageMime | null {
  if (buffer.length >= 8 && buffer.subarray(0, 8).equals(PNG_SIGNATURE)) {
    return "image/png";
  }

  if (
    buffer.length >= 12 &&
    buffer.subarray(0, 4).toString("ascii") === "RIFF" &&
    buffer.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return "image/webp";
  }

  return null;
}

function slugifyName(name: string): string {
  const base = name
    .toLowerCase()
    .replace(/\.[^/.]+$/, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
  return base || "asset";
}

export async function saveUploadedAssetFile(
  buffer: Buffer,
  originalName: string,
  options?: {
    category?: AssetCategory | string;
    slot?: string;
    targetFormat?: AllowedImageMime;
  }
): Promise<{
  fileKey: string;
  imageUrl: string;
  fileType: AllowedImageMime;
  sourceFormat: string;
  sourceHasAlpha: boolean;
  width: number;
  height: number;
}> {
  const processed = await processUploadedImageMiddleware(buffer, {
    category: options?.category ?? "apparel",
    slot: options?.slot ?? "top",
    originalName,
    targetFormat: options?.targetFormat,
  });

  await fs.mkdir(UPLOADS_DIR, { recursive: true });

  const uniqueSuffix = crypto.randomBytes(4).toString("hex");
  const fileKey = `${Date.now()}-${uniqueSuffix}-${slugifyName(originalName)}.${processed.ext}`;
  const targetPath = path.join(UPLOADS_DIR, fileKey);

  await fs.writeFile(targetPath, processed.buffer);

  return {
    fileKey,
    imageUrl: `/uploads/${fileKey}`,
    fileType: processed.fileType,
    sourceFormat: processed.sourceFormat,
    sourceHasAlpha: processed.sourceHasAlpha,
    width: processed.width,
    height: processed.height,
  };
}

export async function deleteUploadedAssetFile(fileKey: string): Promise<void> {
  const safeKey = path.basename(fileKey);
  if (!safeKey || safeKey !== fileKey) {
    throw new Error("Invalid file key");
  }

  const targetPath = path.join(UPLOADS_DIR, safeKey);
  try {
    await fs.unlink(targetPath);
  } catch (err) {
    const code = (err as NodeJS.ErrnoException).code;
    if (code !== "ENOENT") {
      throw err;
    }
  }
}

export async function saveGeneratedImageFile(
  buffer: Buffer,
  prefix = "render"
): Promise<{
  fileKey: string;
  imageUrl: string;
}> {
  await fs.mkdir(GENERATIONS_DIR, { recursive: true });
  const uniqueSuffix = crypto.randomBytes(4).toString("hex");
  const fileKey = `${prefix}-${Date.now()}-${uniqueSuffix}.png`;
  const targetPath = path.join(GENERATIONS_DIR, fileKey);

  await fs.writeFile(targetPath, buffer);

  return {
    fileKey,
    imageUrl: `/generations/${fileKey}`,
  };
}

/**
 * Resolves a public relative asset URL (e.g. '/uploads/foo.webp') safely inside public/
 * and returns its raw Buffer and MIME type.
 */
export async function readPublicImageAsBase64(publicUrlOrPath: string): Promise<{
  base64: string;
  mimeType: string;
}> {
  const normalized = publicUrlOrPath.replace(/^\/+/, "");
  const resolved = path.resolve(PUBLIC_ROOT, normalized);

  if (!resolved.startsWith(PUBLIC_ROOT + path.sep)) {
    throw new Error(`Invalid reference file path: ${publicUrlOrPath}`);
  }

  const buffer = await fs.readFile(resolved);
  const detected = detectImageMimeFromBuffer(buffer);
  const ext = path.extname(resolved).toLowerCase();
  const mimeType =
    detected ??
    (ext === ".jpg" || ext === ".jpeg"
      ? "image/jpeg"
      : ext === ".webp"
        ? "image/webp"
        : "image/png");

  return {
    base64: buffer.toString("base64"),
    mimeType,
  };
}
