import sharp from "sharp";
import {
  MAX_IMAGE_PIXELS,
  MAX_IMAGE_UPLOAD_BYTES,
  getPreferredImageMimeForAsset,
  type AssetCategory,
  type StoredAssetMime,
} from "./types";

export interface ProcessedAssetImage {
  buffer: Buffer;
  fileType: StoredAssetMime;
  ext: "png" | "webp";
  sourceFormat: string;
  sourceHasAlpha: boolean;
  width: number;
  height: number;
}

export interface ImageMiddlewareOptions {
  category: AssetCategory | string;
  slot: string;
  originalName?: string;
  targetFormat?: StoredAssetMime;
}

function tryDecodeUncompressedBmp(buffer: Buffer): {
  raw: Buffer;
  width: number;
  height: number;
} | null {
  if (buffer.length < 54 || buffer.subarray(0, 2).toString("ascii") !== "BM") {
    return null;
  }

  const pixelOffset = buffer.readUInt32LE(10);
  const dibSize = buffer.readUInt32LE(14);
  if (dibSize < 40) return null;

  const width = buffer.readInt32LE(18);
  const heightRaw = buffer.readInt32LE(22);
  const planes = buffer.readUInt16LE(26);
  const bpp = buffer.readUInt16LE(28);
  const compression = buffer.readUInt32LE(30);

  if (
    planes !== 1 ||
    width <= 0 ||
    heightRaw === 0 ||
    width > 20000 ||
    Math.abs(heightRaw) > 20000 ||
    width * Math.abs(heightRaw) > MAX_IMAGE_PIXELS ||
    (bpp !== 24 && bpp !== 32) ||
    (compression !== 0 && !(compression === 3 && bpp === 32))
  ) {
    return null;
  }

  const height = Math.abs(heightRaw);
  const bottomUp = heightRaw > 0;
  const rowStride = Math.floor((bpp * width + 31) / 32) * 4;
  if (pixelOffset + rowStride * height > buffer.length) {
    return null;
  }

  const bytesPerPixel = bpp / 8;
  const rgba = Buffer.alloc(width * height * 4);
  let sawNonZeroAlpha = false;

  for (let y = 0; y < height; y++) {
    const srcY = bottomUp ? height - 1 - y : y;
    const srcRowOffset = pixelOffset + srcY * rowStride;
    const dstRowOffset = y * width * 4;

    for (let x = 0; x < width; x++) {
      const srcIdx = srcRowOffset + x * bytesPerPixel;
      const dstIdx = dstRowOffset + x * 4;
      const b = buffer[srcIdx];
      const g = buffer[srcIdx + 1];
      const r = buffer[srcIdx + 2];
      const a = bytesPerPixel === 4 ? buffer[srcIdx + 3] : 255;
      if (bytesPerPixel === 4 && a !== 0) {
        sawNonZeroAlpha = true;
      }

      rgba[dstIdx] = r;
      rgba[dstIdx + 1] = g;
      rgba[dstIdx + 2] = b;
      rgba[dstIdx + 3] = a;
    }
  }

  // Many 32-bit BI_RGB BMPs leave the padding byte as 0 when intended to be opaque.
  if (bytesPerPixel === 4 && !sawNonZeroAlpha) {
    for (let i = 3; i < rgba.length; i += 4) {
      rgba[i] = 255;
    }
  }

  return { raw: rgba, width, height };
}

/**
 * Image conversion middleware:
 * - Decodes any supported image format (PNG, JPG, WebP, GIF, AVIF, TIFF, SVG, HEIF, BMP)
 * - Auto-orients using EXIF metadata and normalizes to sRGB
 * - Converts to either `image/png` (when transparency is needed for items like bags,
 *   accessories, shoes, props, and individual garments) or `image/webp` (for full-frame
 *   reference images such as backgrounds, poses, and full outfit sets)
 */
export async function processUploadedImageMiddleware(
  inputBuffer: Buffer,
  options: ImageMiddlewareOptions
): Promise<ProcessedAssetImage> {
  if (!inputBuffer || inputBuffer.length === 0) {
    throw new Error("Invalid image file: uploaded file is empty.");
  }

  if (inputBuffer.length > MAX_IMAGE_UPLOAD_BYTES) {
    throw new Error(
      `Image file exceeds the ${Math.round(
        MAX_IMAGE_UPLOAD_BYTES / (1024 * 1024)
      )} MB upload limit.`
    );
  }

  const bmpDecoded = tryDecodeUncompressedBmp(inputBuffer);

  const createPipeline = () =>
    bmpDecoded
      ? sharp(bmpDecoded.raw, {
          raw: {
            width: bmpDecoded.width,
            height: bmpDecoded.height,
            channels: 4,
          },
        }).toColorspace("srgb")
      : sharp(inputBuffer, {
          failOn: "error",
          animated: false,
          limitInputPixels: MAX_IMAGE_PIXELS,
        })
          .rotate()
          .toColorspace("srgb");

  let sourceFormat = bmpDecoded ? "bmp" : "unknown";
  let sourceHasAlpha = false;

  try {
    const [meta, stats] = await Promise.all([
      bmpDecoded
        ? Promise.resolve({
            format: "bmp",
            hasAlpha: true,
            width: bmpDecoded.width,
            height: bmpDecoded.height,
          })
        : sharp(inputBuffer, {
            failOn: "error",
            animated: false,
            limitInputPixels: MAX_IMAGE_PIXELS,
          }).metadata(),
      createPipeline().stats(),
    ]);

    sourceFormat = meta.format || sourceFormat;
    sourceHasAlpha = Boolean(meta.hasAlpha) && !stats.isOpaque;
  } catch (err) {
    const detail = err instanceof Error ? err.message : "Unsupported format";
    const fileLabel = options.originalName ? ` "${options.originalName}"` : "";
    throw new Error(
      `Invalid image file${fileLabel}: could not decode image (${detail}).`
    );
  }

  const targetMime =
    options.targetFormat ??
    getPreferredImageMimeForAsset(options.category, options.slot, {
      hasTransparency: sourceHasAlpha,
    });

  if (targetMime === "image/png") {
    const { data, info } = await createPipeline()
      .png({ compressionLevel: 9, palette: false })
      .toBuffer({ resolveWithObject: true });

    return {
      buffer: data,
      fileType: "image/png",
      ext: "png",
      sourceFormat,
      sourceHasAlpha,
      width: info.width,
      height: info.height,
    };
  }

  const base = createPipeline();
  const isBackground =
    String(options.category ?? "").trim().toLowerCase() === "background";
  const webpPipeline =
    sourceHasAlpha && isBackground
      ? base.flatten({ background: "#ffffff" })
      : base;
  const { data, info } = await webpPipeline
    .webp({ quality: 90, effort: 4 })
    .toBuffer({ resolveWithObject: true });

  return {
    buffer: data,
    fileType: "image/webp",
    ext: "webp",
    sourceFormat,
    sourceHasAlpha,
    width: info.width,
    height: info.height,
  };
}
