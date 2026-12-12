import { query } from "./db";
import { ensureStudioSchema } from "./db-bootstrap";
import { syncAssetEmbedding } from "./semantic-search";
import { deleteUploadedAssetFile, saveUploadedAssetFile } from "./storage";
import { ASSET_CATEGORIES, type Asset, type AssetCategory } from "./types";

export class AssetValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AssetValidationError";
  }
}

export interface CreateAssetInput {
  fileBuffer: Buffer;
  originalFileName: string;
  name: string;
  category: AssetCategory;
  slot: string;
  style?: string | null;
  color_name?: string | null;
  color_hex?: string | null;
  material?: string | null;
  vibe?: string | null;
  tags?: string[];
  metadata?: Record<string, unknown>;
  targetFormat?: Asset["file_type"];
  createdBy?: string | null;
}

export interface CreatedAssetResult {
  asset: Asset;
  conversion: {
    sourceFormat: string;
    outputFileType: Asset["file_type"];
    sourceHasAlpha: boolean;
    width: number;
    height: number;
  };
}

/**
 * Generates a human-friendly title-cased asset name from an image filename.
 */
export function deriveAssetNameFromFilename(fileName: string): string {
  const baseName = fileName
    .split(/[\\/]/)
    .pop()
    ?.replace(/\.[^/.]+$/, "") ?? "";
  const cleaned = baseName
    .replace(/[-_]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/\b\w/g, (c) => c.toUpperCase());
  return cleaned || "Untitled Asset";
}

/**
 * Validates fields, converts the image through the conversion middleware based on
 * asset category/slot, writes the file to public/uploads/, and inserts the DB record.
 */
export async function createAssetWithImage(
  input: CreateAssetInput
): Promise<CreatedAssetResult> {
  const name = String(input.name ?? "").trim();
  const category = String(input.category ?? "").trim() as AssetCategory;
  const slot = String(input.slot ?? "").trim().toLowerCase();

  if (!name) {
    throw new AssetValidationError("Asset name is required.");
  }

  if (!ASSET_CATEGORIES.includes(category)) {
    throw new AssetValidationError(
      `Invalid category "${category}". Must be one of: ${ASSET_CATEGORIES.join(", ")}.`
    );
  }

  if (!slot) {
    throw new AssetValidationError("Asset slot is required.");
  }

  await ensureStudioSchema();
  const isPose = category === "pose";
  const isBackground = category === "background";
  const style = input.style?.trim() || null;
  const colorName = isPose ? null : input.color_name?.trim() || null;
  const rawColorHex = input.color_hex?.trim() || "";
  const colorHex = isPose ? null : rawColorHex || "#000000";
  const material =
    isPose || isBackground ? null : input.material?.trim() || null;
  const vibe = input.vibe?.trim() || null;
  const tags = (input.tags ?? []).map((t) => t.trim()).filter(Boolean);
  const metadata = input.metadata ?? {};

  let stored: Awaited<ReturnType<typeof saveUploadedAssetFile>>;
  try {
    stored = await saveUploadedAssetFile(
      input.fileBuffer,
      input.originalFileName,
      { category, slot, targetFormat: input.targetFormat }
    );
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Invalid image file.";
    throw new AssetValidationError(message);
  }

  try {
    const createdBy = input.createdBy ?? null;
    const result = await query<Asset>(
      `INSERT INTO assets (
        name, category, slot, image_url, file_key, file_type,
        style, color_name, color_hex, material, vibe, tags, metadata, created_by
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
      RETURNING *`,
      [
        name,
        category,
        slot,
        stored.imageUrl,
        stored.fileKey,
        stored.fileType,
        style,
        colorName,
        colorHex,
        material,
        vibe,
        tags,
        JSON.stringify(metadata),
        createdBy,
      ]
    );

    const createdAsset = result.rows[0];
    await syncAssetEmbedding(createdAsset).catch((err) => {
      console.warn("Failed to generate asset semantic embedding:", err);
    });

    return {
      asset: createdAsset,
      conversion: {
        sourceFormat: stored.sourceFormat,
        outputFileType: stored.fileType,
        sourceHasAlpha: stored.sourceHasAlpha,
        width: stored.width,
        height: stored.height,
      },
    };
  } catch (err) {
    await deleteUploadedAssetFile(stored.fileKey).catch(() => {});
    throw err;
  }
}
