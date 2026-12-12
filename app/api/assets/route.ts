import { NextResponse } from "next/server";
import {
  AssetValidationError,
  createAssetWithImage,
} from "@/lib/asset-service";
import { requireUserRole } from "@/lib/auth";
import { query } from "@/lib/db";
import { ensureStudioSchema } from "@/lib/db-bootstrap";
import {
  queryFacets,
  searchAssetsSemantic,
} from "@/lib/semantic-search";
import {
  ASSET_CATEGORIES,
  MAX_IMAGE_UPLOAD_BYTES,
  SEMANTIC_SEARCH_MODES,
  buildCategoryMetadata,
  parseTagsValue,
  parseTargetImageFormatOverride,
  type Asset,
  type AssetCategory,
  type SemanticSearchMeta,
  type SemanticSearchMode,
  type StoredAssetMime,
} from "@/lib/types";

const SORT_MAP: Record<string, string> = {
  newest: "a.created_at DESC",
  name: "LOWER(a.name) ASC, a.created_at DESC",
  style: "LOWER(COALESCE(a.style, 'zzz')) ASC, LOWER(a.name) ASC",
  color: "LOWER(COALESCE(a.color_name, 'zzz')) ASC, LOWER(a.name) ASC",
  material: "LOWER(COALESCE(a.material, 'zzz')) ASC, LOWER(a.name) ASC",
  vibe: "LOWER(COALESCE(a.vibe, 'zzz')) ASC, LOWER(a.name) ASC",
};

export async function GET(request: Request) {
  try {
    await ensureStudioSchema();
    const { searchParams } = new URL(request.url);
    const category = searchParams.get("category")?.trim();
    const slot = searchParams.get("slot")?.trim();
    const style = searchParams.get("style")?.trim();
    const material = searchParams.get("material")?.trim();
    const vibe = searchParams.get("vibe")?.trim();
    const search = searchParams.get("search")?.trim();
    const rawMode = searchParams.get("mode")?.trim().toLowerCase() ?? "hybrid";
    const mode: SemanticSearchMode = (
      SEMANTIC_SEARCH_MODES as readonly string[]
    ).includes(rawMode)
      ? (rawMode as SemanticSearchMode)
      : "hybrid";
    const limitParam = Number(searchParams.get("limit") ?? 0);
    const limit =
      Number.isFinite(limitParam) && limitParam > 0
        ? Math.min(200, Math.floor(limitParam))
        : undefined;
    const sortKey = searchParams.get("sort")?.trim() || "newest";
    const includeArchived = searchParams.get("includeArchived") === "true";

    if (search && mode !== "keyword") {
      const semanticResult = await searchAssetsSemantic({
        search,
        mode,
        category: category || undefined,
        slot: slot || undefined,
        style: style || undefined,
        material: material || undefined,
        vibe: vibe || undefined,
        includeArchived,
        limit,
      });

      return NextResponse.json(semanticResult);
    }

    const searchStart = Date.now();
    const conditions: string[] = [];
    const params: unknown[] = [];

    if (!includeArchived) {
      conditions.push("a.is_archived = FALSE");
    }

    if (category) {
      params.push(category);
      conditions.push(`a.category = $${params.length}`);
    }

    if (slot) {
      params.push(slot);
      conditions.push(`LOWER(a.slot) = LOWER($${params.length})`);
    }

    if (style) {
      params.push(style);
      conditions.push(`LOWER(a.style) = LOWER($${params.length})`);
    }

    if (material) {
      params.push(material);
      conditions.push(`LOWER(a.material) = LOWER($${params.length})`);
    }

    if (vibe) {
      params.push(vibe);
      conditions.push(`LOWER(a.vibe) = LOWER($${params.length})`);
    }

    if (search) {
      params.push(`%${search}%`);
      const idx = params.length;
      conditions.push(
        `(a.name ILIKE $${idx} OR COALESCE(a.style, '') ILIKE $${idx} OR COALESCE(a.color_name, '') ILIKE $${idx} OR COALESCE(a.material, '') ILIKE $${idx} OR COALESCE(a.vibe, '') ILIKE $${idx} OR a.slot ILIKE $${idx} OR array_to_string(a.tags, ',') ILIKE $${idx} OR COALESCE(a.metadata::text, '') ILIKE $${idx})`
      );
    }

    const whereClause =
      conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";
    const orderBy = SORT_MAP[sortKey] ?? SORT_MAP.newest;

    const [assetsResult, filters] = await Promise.all([
      query<Asset>(
        `SELECT a.*, u.name AS creator_name
         FROM assets a
         LEFT JOIN users u ON u.id = a.created_by
         ${whereClause}
         ORDER BY ${orderBy}`,
        params
      ),
      queryFacets(),
    ]);

    const searchMeta: SemanticSearchMeta | null = search
      ? {
          query: search,
          mode: "keyword",
          backend: "sql-like",
          embeddingProvider: "sql",
          embeddingModel: "ILIKE",
          embeddingDim: 0,
          totalMatched: assetsResult.rows.length,
          indexedCatalogCount: assetsResult.rows.length,
          latencyMs: Date.now() - searchStart,
          autoIndexedCount: 0,
        }
      : null;

    return NextResponse.json({
      assets: assetsResult.rows,
      filters,
      ...(searchMeta ? { searchMeta } : {}),
    });
  } catch (error) {
    console.error("GET /api/assets error:", error);
    const message =
      error instanceof Error ? error.message : "Failed to fetch assets";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const auth = await requireUserRole(["admin", "contributor"]);
    if (auth.errorResponse) return auth.errorResponse;

    const formData = await request.formData();
    const file = formData.get("file");
    const name = String(formData.get("name") ?? "").trim();
    const category = String(formData.get("category") ?? "").trim() as AssetCategory;
    const slot = String(formData.get("slot") ?? "").trim().toLowerCase();

    if (!(file instanceof File) || file.size === 0) {
      return NextResponse.json(
        { error: "An image file is required." },
        { status: 400 }
      );
    }

    if (file.size > MAX_IMAGE_UPLOAD_BYTES) {
      return NextResponse.json(
        {
          error: `Image file exceeds the ${Math.round(
            MAX_IMAGE_UPLOAD_BYTES / (1024 * 1024)
          )} MB upload limit.`,
        },
        { status: 413 }
      );
    }

    if (!ASSET_CATEGORIES.includes(category)) {
      return NextResponse.json(
        {
          error: `Invalid category "${category}". Must be one of: ${ASSET_CATEGORIES.join(", ")}.`,
        },
        { status: 400 }
      );
    }

    let rawMetadataObj: Record<string, unknown> = {};
    const rawMetadata = formData.get("metadata");
    if (typeof rawMetadata === "string" && rawMetadata.trim()) {
      try {
        const parsed = JSON.parse(rawMetadata);
        if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
          rawMetadataObj = parsed as Record<string, unknown>;
        }
      } catch {
        return NextResponse.json(
          { error: "Invalid JSON in metadata field." },
          { status: 400 }
        );
      }
    }

    const rawTargetFormat =
      formData.get("target_format") ?? formData.get("output_format");
    let targetFormat: StoredAssetMime | undefined;
    try {
      targetFormat = parseTargetImageFormatOverride(
        typeof rawTargetFormat === "string" ? rawTargetFormat : undefined
      );
    } catch (err) {
      return NextResponse.json(
        {
          error:
            err instanceof Error ? err.message : "Invalid target output format.",
        },
        { status: 400 }
      );
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    if (buffer.length > MAX_IMAGE_UPLOAD_BYTES) {
      return NextResponse.json(
        {
          error: `Image file exceeds the ${Math.round(
            MAX_IMAGE_UPLOAD_BYTES / (1024 * 1024)
          )} MB upload limit.`,
        },
        { status: 413 }
      );
    }
    const tags = parseTagsValue(
      typeof formData.get("tags") === "string" ? formData.get("tags") : undefined
    );

    const created = await createAssetWithImage({
      fileBuffer: buffer,
      originalFileName: file.name,
      name,
      category,
      slot,
      style: String(formData.get("style") ?? ""),
      color_name: String(formData.get("color_name") ?? ""),
      color_hex: String(formData.get("color_hex") ?? ""),
      material: String(formData.get("material") ?? ""),
      vibe: String(formData.get("vibe") ?? ""),
      tags: tags ?? [],
      metadata: buildCategoryMetadata(rawMetadataObj, category, rawMetadataObj),
      targetFormat,
      createdBy: auth.user.id,
    });

    return NextResponse.json(
      { asset: created.asset, conversion: created.conversion },
      { status: 201 }
    );
  } catch (error) {
    console.error("POST /api/assets error:", error);
    const message =
      error instanceof Error ? error.message : "Failed to upload asset";
    const status = error instanceof AssetValidationError ? 400 : 500;
    return NextResponse.json({ error: message }, { status });
  }
}
