import path from "node:path";
import JSZip from "jszip";
import {
  createAssetWithImage,
  deriveAssetNameFromFilename,
} from "./asset-service";
import {
  ASSET_CATEGORIES,
  MAX_BATCH_JSON_BYTES,
  MAX_BATCH_UNCOMPRESSED_BYTES,
  MAX_BATCH_ZIP_BYTES,
  MAX_BATCH_ZIP_FILES,
  MAX_IMAGE_UPLOAD_BYTES,
  buildCategoryMetadata,
  parseTagsValue,
  parseTargetImageFormatOverride,
  type Asset,
  type AssetCategory,
  type StoredAssetMime,
} from "./types";

const SUPPORTED_IMAGE_EXTENSIONS = new Set([
  ".png",
  ".jpg",
  ".jpeg",
  ".webp",
  ".gif",
  ".avif",
  ".tiff",
  ".tif",
  ".bmp",
  ".svg",
  ".heic",
  ".heif",
]);

const RESERVED_METADATA_KEYS = new Set([
  "file",
  "filename",
  "image",
  "name",
  "title",
  "category",
  "slot",
  "style",
  "color_name",
  "colorName",
  "color",
  "color_hex",
  "colorHex",
  "hex",
  "material",
  "vibe",
  "tags",
  "metadata",
  "target_format",
  "output_format",
  "targetFormat",
  "outputFormat",
]);

export interface BatchAssetItemResult {
  file: string;
  jsonFile: string | null;
  status: "imported" | "failed" | "skipped";
  asset?: Asset;
  sourceFormat?: string;
  outputFileType?: Asset["file_type"];
  error?: string;
}

export interface BatchImportResult {
  totalImages: number;
  importedCount: number;
  failedCount: number;
  skippedCount: number;
  assets: Asset[];
  results: BatchAssetItemResult[];
  orphanJsonFiles: string[];
}

export interface ProcessBatchZipOptions {
  defaultCategory?: string;
  defaultSlot?: string;
  importUnmatched?: boolean;
  defaultTargetFormat?: StoredAssetMime;
  createdBy?: string | null;
}

interface ZipFileEntry {
  path: string;
  basename: string;
  ext: string;
  stemWithDir: string;
  baseStem: string;
  zipObject: JSZip.JSZipObject;
}

function normalizeZipPath(rawPath: string): string {
  return rawPath.replace(/\\/g, "/").replace(/^\/+/, "");
}

function shouldIgnoreZipPath(normalizedPath: string): boolean {
  const parts = normalizedPath.split("/");
  if (parts.some((seg) => seg === "__MACOSX" || seg.startsWith("."))) {
    return true;
  }
  const base = parts[parts.length - 1]?.toLowerCase() ?? "";
  return base === "thumbs.db" || base === "desktop.ini";
}

function getStringField(
  obj: Record<string, unknown>,
  keys: string[]
): string | undefined {
  for (const key of keys) {
    const val = obj[key];
    if (typeof val === "string" && val.trim()) {
      return val.trim();
    }
  }
  return undefined;
}

function buildZipEntryDescriptor(
  rawPath: string,
  zipObject: JSZip.JSZipObject
): ZipFileEntry {
  const normalized = normalizeZipPath(rawPath);
  const ext = path.posix.extname(normalized).toLowerCase();
  const basename = path.posix.basename(normalized);
  const baseWithoutExt = basename.slice(
    0,
    ext ? basename.length - ext.length : undefined
  );
  const dir = path.posix.dirname(normalized);
  const stemWithDir = (
    dir === "." ? baseWithoutExt : `${dir}/${baseWithoutExt}`
  ).toLowerCase();

  return {
    path: normalized,
    basename,
    ext,
    stemWithDir,
    baseStem: baseWithoutExt.toLowerCase(),
    zipObject,
  };
}

function parseManifestEntries(
  parsed: unknown
): Map<string, Record<string, unknown>> {
  const map = new Map<string, Record<string, unknown>>();
  if (Array.isArray(parsed)) {
    for (const item of parsed) {
      if (!item || typeof item !== "object" || Array.isArray(item)) continue;
      const record = item as Record<string, unknown>;
      const ref = getStringField(record, ["file", "filename", "image"]);
      if (ref) {
        const clean = normalizeZipPath(ref).toLowerCase();
        map.set(clean, record);
        map.set(path.posix.basename(clean), record);
      }
    }
  } else if (parsed && typeof parsed === "object") {
    const obj = parsed as Record<string, unknown>;
    for (const [key, val] of Object.entries(obj)) {
      if (val && typeof val === "object" && !Array.isArray(val)) {
        const clean = normalizeZipPath(key).toLowerCase();
        map.set(clean, val as Record<string, unknown>);
        map.set(path.posix.basename(clean), val as Record<string, unknown>);
      }
    }
  }
  return map;
}

async function readZipEntryWithLimit(
  zipObject: JSZip.JSZipObject,
  maxBytes: number,
  label: string
): Promise<Buffer> {
  if (maxBytes <= 0) {
    throw new Error(
      `ZIP archive uncompressed content exceeds the ${Math.round(
        MAX_BATCH_UNCOMPRESSED_BYTES / (1024 * 1024)
      )} MB safety limit.`
    );
  }

  const meta = (
    zipObject as unknown as { _data?: { uncompressedSize?: number } }
  )._data;
  if (
    typeof meta?.uncompressedSize === "number" &&
    meta.uncompressedSize > maxBytes
  ) {
    throw new Error(
      `"${label}" exceeds the allowed uncompressed size limit.`
    );
  }

  return new Promise<Buffer>((resolve, reject) => {
    const chunks: Buffer[] = [];
    let total = 0;
    let settled = false;

    const stream = zipObject.nodeStream("nodebuffer") as NodeJS.ReadableStream & {
      destroy?: () => void;
    };
    stream.on("data", (chunk: Buffer) => {
      if (settled) return;
      total += chunk.length;
      if (total > maxBytes) {
        settled = true;
        stream.pause?.();
        stream.destroy?.();
        reject(
          new Error(`"${label}" exceeds the allowed uncompressed size limit.`)
        );
        return;
      }
      chunks.push(chunk);
    });
    stream.on("error", (err) => {
      if (!settled) {
        settled = true;
        reject(err);
      }
    });
    stream.on("end", () => {
      if (!settled) {
        settled = true;
        resolve(Buffer.concat(chunks, total));
      }
    });
  });
}

export async function processBatchAssetZip(
  zipBuffer: Buffer,
  options: ProcessBatchZipOptions = {}
): Promise<BatchImportResult> {
  if (zipBuffer.length > MAX_BATCH_ZIP_BYTES) {
    throw new Error(
      `ZIP archive exceeds the ${Math.round(
        MAX_BATCH_ZIP_BYTES / (1024 * 1024)
      )} MB upload limit.`
    );
  }

  let zip: JSZip;
  try {
    zip = await JSZip.loadAsync(zipBuffer);
  } catch {
    throw new Error("Invalid ZIP archive. Please upload a valid .zip file.");
  }

  const imageEntries: ZipFileEntry[] = [];
  const jsonEntries: ZipFileEntry[] = [];

  for (const [rawPath, zipObject] of Object.entries(zip.files)) {
    if (zipObject.dir) continue;
    const normalized = normalizeZipPath(rawPath);
    if (!normalized || shouldIgnoreZipPath(normalized)) continue;

    const entry = buildZipEntryDescriptor(normalized, zipObject);
    if (SUPPORTED_IMAGE_EXTENSIONS.has(entry.ext)) {
      imageEntries.push(entry);
    } else if (entry.ext === ".json") {
      jsonEntries.push(entry);
    }
  }

  if (imageEntries.length === 0) {
    throw new Error(
      "The ZIP archive does not contain any supported image files."
    );
  }

  if (imageEntries.length + jsonEntries.length > MAX_BATCH_ZIP_FILES) {
    throw new Error(
      `ZIP archive contains too many files (${
        imageEntries.length + jsonEntries.length
      }; max ${MAX_BATCH_ZIP_FILES}).`
    );
  }

  let cumulativeUncompressedBytes = 0;
  const consumeEntryBytes = async (
    entry: ZipFileEntry,
    perEntryCap: number
  ): Promise<Buffer> => {
    const remainingBudget =
      MAX_BATCH_UNCOMPRESSED_BYTES - cumulativeUncompressedBytes;
    const allowed = Math.min(perEntryCap, remainingBudget);
    const buf = await readZipEntryWithLimit(
      entry.zipObject,
      allowed,
      entry.path
    );
    cumulativeUncompressedBytes += buf.length;
    return buf;
  };

  imageEntries.sort((a, b) => a.path.localeCompare(b.path));

  const jsonByStemWithDir = new Map<string, ZipFileEntry>();
  const jsonByBaseStem = new Map<string, ZipFileEntry[]>();

  for (const j of jsonEntries) {
    jsonByStemWithDir.set(j.stemWithDir, j);
    const list = jsonByBaseStem.get(j.baseStem) ?? [];
    list.push(j);
    jsonByBaseStem.set(j.baseStem, list);
  }

  // Optional fallback manifest.json / assets.json when no per-file sidecar matched
  const manifestMap = new Map<string, Record<string, unknown>>();
  const manifestEntryPaths = new Set<string>();
  const imageStemSet = new Set(imageEntries.map((img) => img.stemWithDir));

  for (const j of jsonEntries) {
    const baseLower = j.basename.toLowerCase();
    const isReservedManifestName =
      baseLower === "manifest.json" ||
      baseLower === "assets.json" ||
      baseLower === "batch.json";
    if (!isReservedManifestName || imageStemSet.has(j.stemWithDir)) {
      continue;
    }
    try {
      const contentBuf = await consumeEntryBytes(j, MAX_BATCH_JSON_BYTES);
      const parsed = JSON.parse(contentBuf.toString("utf8"));
      const parsedMap = parseManifestEntries(parsed);
      if (parsedMap.size > 0) {
        manifestEntryPaths.add(j.path);
        for (const [k, v] of parsedMap.entries()) {
          manifestMap.set(k, v);
        }
      }
    } catch {
      // Ignore malformed optional manifest unless used
    }
  }

  const matchedJsonPaths = new Set<string>();
  const results: BatchAssetItemResult[] = [];
  const createdAssets: Asset[] = [];
  let importedCount = 0;
  let failedCount = 0;
  let skippedCount = 0;

  for (const img of imageEntries) {
    let matchedJson: ZipFileEntry | undefined = jsonByStemWithDir.get(
      img.stemWithDir
    );
    if (!matchedJson) {
      const candidates = jsonByBaseStem.get(img.baseStem) ?? [];
      if (candidates.length === 1) {
        matchedJson = candidates[0];
      }
    }

    let rawDescriptor: Record<string, unknown> | null = null;
    let jsonLabel: string | null = null;

    if (matchedJson) {
      matchedJsonPaths.add(matchedJson.path);
      jsonLabel = matchedJson.path;
      try {
        const textBuf = await consumeEntryBytes(matchedJson, MAX_BATCH_JSON_BYTES);
        const parsed = JSON.parse(textBuf.toString("utf8"));
        if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
          throw new Error("JSON descriptor must be an object.");
        }
        rawDescriptor = parsed as Record<string, unknown>;
      } catch (err) {
        failedCount += 1;
        results.push({
          file: img.path,
          jsonFile: jsonLabel,
          status: "failed",
          error: `Invalid JSON in "${matchedJson.path}": ${
            err instanceof Error ? err.message : "parse error"
          }`,
        });
        continue;
      }
    } else {
      const manifestItem =
        manifestMap.get(img.path.toLowerCase()) ??
        manifestMap.get(img.basename.toLowerCase()) ??
        manifestMap.get(img.baseStem);
      if (manifestItem) {
        rawDescriptor = manifestItem;
        jsonLabel = "manifest.json";
      }
    }

    if (!rawDescriptor && !options.importUnmatched) {
      skippedCount += 1;
      results.push({
        file: img.path,
        jsonFile: null,
        status: "skipped",
        error: `No matching .json file found for "${img.basename}".`,
      });
      continue;
    }

    const descriptor = rawDescriptor ?? {};
    const categoryRaw = (
      getStringField(descriptor, ["category"]) ??
      options.defaultCategory?.trim() ??
      ""
    ).toLowerCase() as AssetCategory;
    const slotRaw = (
      getStringField(descriptor, ["slot"]) ??
      options.defaultSlot?.trim() ??
      ""
    ).toLowerCase();

    if (!ASSET_CATEGORIES.includes(categoryRaw)) {
      failedCount += 1;
      results.push({
        file: img.path,
        jsonFile: jsonLabel,
        status: "failed",
        error: categoryRaw
          ? `Invalid category "${categoryRaw}". Must be one of: ${ASSET_CATEGORIES.join(", ")}.`
          : "Missing category in JSON (and no default category selected).",
      });
      continue;
    }

    if (!slotRaw) {
      failedCount += 1;
      results.push({
        file: img.path,
        jsonFile: jsonLabel,
        status: "failed",
        error: "Missing slot in JSON (and no default slot selected).",
      });
      continue;
    }

    const assetName =
      getStringField(descriptor, ["name", "title"]) ??
      deriveAssetNameFromFilename(img.basename);

    const nestedMetadata =
      descriptor.metadata &&
      typeof descriptor.metadata === "object" &&
      !Array.isArray(descriptor.metadata)
        ? (descriptor.metadata as Record<string, unknown>)
        : {};

    const extraMetadata: Record<string, unknown> = { ...nestedMetadata };
    for (const [k, v] of Object.entries(descriptor)) {
      if (
        !RESERVED_METADATA_KEYS.has(k) &&
        v !== undefined &&
        v !== null &&
        v !== ""
      ) {
        extraMetadata[k] = v;
      }
    }

    const metadata = buildCategoryMetadata(
      descriptor,
      categoryRaw,
      extraMetadata
    );
    const tags = parseTagsValue(descriptor.tags) ?? [];

    let resolvedTargetFormat: StoredAssetMime | undefined;
    try {
      const itemRawFormat = getStringField(descriptor, [
        "target_format",
        "output_format",
        "targetFormat",
        "outputFormat",
      ]);
      resolvedTargetFormat =
        parseTargetImageFormatOverride(itemRawFormat) ??
        options.defaultTargetFormat;
    } catch (err) {
      failedCount += 1;
      results.push({
        file: img.path,
        jsonFile: jsonLabel,
        status: "failed",
        error:
          err instanceof Error
            ? err.message
            : "Invalid target_format / output_format value in JSON.",
      });
      continue;
    }

    try {
      const imgBuffer = await consumeEntryBytes(img, MAX_IMAGE_UPLOAD_BYTES);
      const created = await createAssetWithImage({
        fileBuffer: imgBuffer,
        originalFileName: img.basename,
        name: assetName,
        category: categoryRaw,
        slot: slotRaw,
        style: getStringField(descriptor, ["style"]) ?? null,
        color_name:
          getStringField(descriptor, ["color_name", "colorName", "color"]) ??
          null,
        color_hex:
          getStringField(descriptor, ["color_hex", "colorHex", "hex"]) ?? null,
        material: getStringField(descriptor, ["material"]) ?? null,
        vibe: getStringField(descriptor, ["vibe"]) ?? null,
        tags,
        metadata,
        targetFormat: resolvedTargetFormat,
        createdBy: options.createdBy ?? null,
      });

      importedCount += 1;
      createdAssets.push(created.asset);
      results.push({
        file: img.path,
        jsonFile: jsonLabel,
        status: "imported",
        asset: created.asset,
        sourceFormat: created.conversion.sourceFormat,
        outputFileType: created.conversion.outputFileType,
      });
    } catch (err) {
      failedCount += 1;
      results.push({
        file: img.path,
        jsonFile: jsonLabel,
        status: "failed",
        error: err instanceof Error ? err.message : "Failed to import asset",
      });
    }
  }

  const orphanJsonFiles = jsonEntries
    .filter((j) => !matchedJsonPaths.has(j.path) && !manifestEntryPaths.has(j.path))
    .map((j) => j.path)
    .sort();

  return {
    totalImages: imageEntries.length,
    importedCount,
    failedCount,
    skippedCount,
    assets: createdAssets,
    results,
    orphanJsonFiles,
  };
}
