import { query } from "./db";
import { ensureStudioSchema } from "./db-bootstrap";
import {
  buildAssetEmbeddingDocument,
  cosineSimilarityNormalized,
  generateTextEmbedding,
  getActiveEmbeddingConfig,
  toPgVectorLiteral,
} from "./embeddings";
import type {
  Asset,
  SemanticSearchMeta,
  SemanticSearchMode,
  VectorIndexStatus,
} from "./types";

interface PgVectorCapability {
  pgvectorAvailable: boolean;
  pgvectorEnabled: boolean;
}

export async function inspectPgVectorCapability(
  upgradeIfAvailable = false
): Promise<PgVectorCapability> {
  await ensureStudioSchema();

  const initial = await query<{ available: boolean; enabled: boolean }>(`
    SELECT
      EXISTS(SELECT 1 FROM pg_available_extensions WHERE name = 'vector') AS available,
      EXISTS(SELECT 1 FROM pg_extension WHERE extname = 'vector') AS enabled
  `);

  let pgvectorAvailable = Boolean(initial.rows[0]?.available);
  let pgvectorEnabled = Boolean(initial.rows[0]?.enabled);

  if (pgvectorAvailable && (!pgvectorEnabled || upgradeIfAvailable)) {
    await query(`
      DO $$
      BEGIN
        CREATE EXTENSION IF NOT EXISTS "vector";
        EXECUTE 'ALTER TABLE asset_embeddings ADD COLUMN IF NOT EXISTS embedding vector(384)';
        EXECUTE 'UPDATE asset_embeddings SET embedding = (embedding_array::real[])::vector(384) WHERE embedding IS NULL AND embedding_dim = 384';
        EXECUTE 'CREATE INDEX IF NOT EXISTS idx_asset_embeddings_hnsw ON asset_embeddings USING hnsw (embedding vector_cosine_ops)';
      END $$;
    `);
    const recheck = await query<{ available: boolean; enabled: boolean }>(`
      SELECT
        EXISTS(SELECT 1 FROM pg_available_extensions WHERE name = 'vector') AS available,
        EXISTS(SELECT 1 FROM pg_extension WHERE extname = 'vector') AS enabled
    `);
    pgvectorAvailable = Boolean(recheck.rows[0]?.available);
    pgvectorEnabled = Boolean(recheck.rows[0]?.enabled);
  }

  return { pgvectorAvailable, pgvectorEnabled };
}

export async function getVectorIndexStatus(
  upgradeIfAvailable = false
): Promise<VectorIndexStatus> {
  const cap = await inspectPgVectorCapability(upgradeIfAvailable);
  const cfg = getActiveEmbeddingConfig();

  const counts = await query<{
    total_active: number;
    indexed_matching: number;
  }>(
    `SELECT
       (SELECT COUNT(*)::int FROM assets WHERE is_archived = FALSE) AS total_active,
       (SELECT COUNT(*)::int
        FROM assets a
        JOIN asset_embeddings ae ON ae.asset_id = a.id
        WHERE a.is_archived = FALSE
          AND ae.embedding_model = $1
          AND ae.embedding_dim = $2
          ${cap.pgvectorEnabled ? "AND ae.embedding IS NOT NULL" : ""}
       ) AS indexed_matching`,
    [cfg.model, cfg.dim]
  );

  const totalActiveAssets = counts.rows[0]?.total_active ?? 0;
  const indexedAssetsCount = counts.rows[0]?.indexed_matching ?? 0;

  return {
    pgvectorAvailable: cap.pgvectorAvailable,
    pgvectorEnabled: cap.pgvectorEnabled,
    activeBackend: cap.pgvectorEnabled ? "pgvector" : "pg-array",
    embeddingProvider: cfg.provider,
    embeddingModel: cfg.model,
    embeddingDim: cfg.dim,
    totalActiveAssets,
    indexedAssetsCount,
    staleOrMissingCount: Math.max(0, totalActiveAssets - indexedAssetsCount),
  };
}

/**
 * Generates (or updates) the persisted PostgreSQL embedding row for a single asset.
 * Writes both portable DOUBLE PRECISION[] storage and native pgvector `vector(384)`
 * when the pgvector extension is active.
 */
export async function syncAssetEmbedding(
  asset: Asset,
  options?: { force?: boolean; pgvectorEnabled?: boolean }
): Promise<{ updated: boolean }> {
  await ensureStudioSchema();
  const cfg = getActiveEmbeddingConfig();
  const { text, contentHash } = buildAssetEmbeddingDocument(asset);

  if (!options?.force) {
    const existing = await query<{
      content_hash: string;
      embedding_model: string;
      embedding_dim: number;
    }>(
      `SELECT content_hash, embedding_model, embedding_dim
       FROM asset_embeddings
       WHERE asset_id = $1`,
      [asset.id]
    );
    const row = existing.rows[0];
    if (
      row &&
      row.content_hash === contentHash &&
      row.embedding_model === cfg.model &&
      row.embedding_dim === cfg.dim
    ) {
      return { updated: false };
    }
  }

  const generated = await generateTextEmbedding(text);
  const pgvectorEnabled =
    typeof options?.pgvectorEnabled === "boolean"
      ? options.pgvectorEnabled
      : (await inspectPgVectorCapability()).pgvectorEnabled;

  if (pgvectorEnabled) {
    const vectorLiteral = toPgVectorLiteral(generated.vector);
    await query(
      `INSERT INTO asset_embeddings (
         asset_id, embedding_model, embedding_dim, embedding_provider,
         embedding_text, content_hash, embedding_array, embedding, updated_at
       ) VALUES ($1, $2, $3, $4, $5, $6, $7::double precision[], $8::vector(384), NOW())
       ON CONFLICT (asset_id) DO UPDATE SET
         embedding_model = EXCLUDED.embedding_model,
         embedding_dim = EXCLUDED.embedding_dim,
         embedding_provider = EXCLUDED.embedding_provider,
         embedding_text = EXCLUDED.embedding_text,
         content_hash = EXCLUDED.content_hash,
         embedding_array = EXCLUDED.embedding_array,
         embedding = EXCLUDED.embedding,
         updated_at = NOW()`,
      [
        asset.id,
        generated.model,
        generated.dim,
        generated.provider,
        text,
        contentHash,
        generated.vector,
        vectorLiteral,
      ]
    );
  } else {
    await query(
      `INSERT INTO asset_embeddings (
         asset_id, embedding_model, embedding_dim, embedding_provider,
         embedding_text, content_hash, embedding_array, updated_at
       ) VALUES ($1, $2, $3, $4, $5, $6, $7::double precision[], NOW())
       ON CONFLICT (asset_id) DO UPDATE SET
         embedding_model = EXCLUDED.embedding_model,
         embedding_dim = EXCLUDED.embedding_dim,
         embedding_provider = EXCLUDED.embedding_provider,
         embedding_text = EXCLUDED.embedding_text,
         content_hash = EXCLUDED.content_hash,
         embedding_array = EXCLUDED.embedding_array,
         updated_at = NOW()`,
      [
        asset.id,
        generated.model,
        generated.dim,
        generated.provider,
        text,
        contentHash,
        generated.vector,
      ]
    );
  }

  return { updated: true };
}

/**
 * Indexes all active assets whose embedding is missing, stale (content_hash changed),
 * or computed under a different embedding model.
 */
export async function syncCatalogEmbeddings(options?: {
  force?: boolean;
  includeArchived?: boolean;
  limit?: number;
}): Promise<{
  indexedNow: number;
  skippedUnchanged: number;
  durationMs: number;
  status: VectorIndexStatus;
}> {
  const start = Date.now();
  const cap = await inspectPgVectorCapability(Boolean(options?.force));
  const cfg = getActiveEmbeddingConfig();

  const candidatesRes = await query<
    Asset & {
      existing_hash: string | null;
      existing_model: string | null;
      existing_dim: number | null;
    }
  >(
    `SELECT a.*,
            ae.content_hash AS existing_hash,
            ae.embedding_model AS existing_model,
            ae.embedding_dim AS existing_dim
     FROM assets a
     LEFT JOIN asset_embeddings ae ON ae.asset_id = a.id
     ${options?.includeArchived ? "" : "WHERE a.is_archived = FALSE"}
     ORDER BY a.created_at DESC`
  );

  let indexedNow = 0;
  let skippedUnchanged = 0;
  const maxToProcess = options?.limit ?? Number.POSITIVE_INFINITY;

  for (const row of candidatesRes.rows) {
    const { contentHash } = buildAssetEmbeddingDocument(row);
    const upToDate =
      !options?.force &&
      row.existing_hash === contentHash &&
      row.existing_model === cfg.model &&
      row.existing_dim === cfg.dim;

    if (upToDate) {
      skippedUnchanged++;
      continue;
    }

    if (indexedNow >= maxToProcess) break;

    const { updated } = await syncAssetEmbedding(row, {
      force: true,
      pgvectorEnabled: cap.pgvectorEnabled,
    });
    if (updated) indexedNow++;
  }

  const status = await getVectorIndexStatus();
  return {
    indexedNow,
    skippedUnchanged,
    durationMs: Date.now() - start,
    status,
  };
}

function computeLexicalScore(asset: Asset, queryTokens: string[], fullQuery: string): number {
  if (queryTokens.length === 0) return 0;
  const fullLower = fullQuery.trim().toLowerCase();
  const nameLower = asset.name.toLowerCase();
  const haystackParts = [
    asset.name,
    asset.category,
    asset.slot,
    asset.style ?? "",
    asset.color_name ?? "",
    asset.material ?? "",
    asset.vibe ?? "",
    ...(asset.tags ?? []),
    JSON.stringify(asset.metadata ?? {}),
  ]
    .join(" ")
    .toLowerCase();

  let matchedTokens = 0;
  for (const token of queryTokens) {
    if (haystackParts.includes(token)) {
      matchedTokens++;
    }
  }

  let score = matchedTokens / queryTokens.length;
  if (fullLower.length >= 2 && nameLower.includes(fullLower)) {
    score = Math.min(1, score + 0.35);
  }
  return Number(Math.min(1, score).toFixed(4));
}

export interface SemanticSearchAssetsParams {
  search: string;
  mode?: SemanticSearchMode;
  category?: string;
  slot?: string;
  style?: string;
  material?: string;
  vibe?: string;
  includeArchived?: boolean;
  limit?: number;
}

export interface SearchFilterFacets {
  slots: string[];
  styles: string[];
  materials: string[];
  vibes: string[];
}

export async function queryFacets(): Promise<SearchFilterFacets> {
  const facetsResult = await query<SearchFilterFacets>(`
    SELECT
      COALESCE(ARRAY(SELECT DISTINCT slot FROM assets WHERE is_archived = FALSE AND slot IS NOT NULL ORDER BY slot), '{}') AS slots,
      COALESCE(ARRAY(SELECT DISTINCT style FROM assets WHERE is_archived = FALSE AND style IS NOT NULL AND style <> '' ORDER BY style), '{}') AS styles,
      COALESCE(ARRAY(SELECT DISTINCT material FROM assets WHERE is_archived = FALSE AND material IS NOT NULL AND material <> '' ORDER BY material), '{}') AS materials,
      COALESCE(ARRAY(SELECT DISTINCT vibe FROM assets WHERE is_archived = FALSE AND vibe IS NOT NULL AND vibe <> '' ORDER BY vibe), '{}') AS vibes
  `);

  return (
    facetsResult.rows[0] ?? {
      slots: [],
      styles: [],
      materials: [],
      vibes: [],
    }
  );
}

/**
 * Executes semantic or hybrid (vector similarity + lexical attribute match) search
 * across active ATELIER assets. Automatically embeds missing catalog entries first.
 */
export async function searchAssetsSemantic(
  params: SemanticSearchAssetsParams
): Promise<{
  assets: Asset[];
  filters: SearchFilterFacets;
  searchMeta: SemanticSearchMeta;
}> {
  const start = Date.now();
  const mode: SemanticSearchMode = params.mode ?? "hybrid";

  // Automatically bring missing/stale embeddings up to date before searching
  const syncReport = await syncCatalogEmbeddings({
    includeArchived: params.includeArchived,
  });

  const cap = await inspectPgVectorCapability();
  const cfg = getActiveEmbeddingConfig();
  const qEmbed = await generateTextEmbedding(params.search);

  const conditions: string[] = [];
  const sqlParams: unknown[] = [];

  if (!params.includeArchived) {
    conditions.push("a.is_archived = FALSE");
  }
  if (params.category) {
    sqlParams.push(params.category);
    conditions.push(`a.category = $${sqlParams.length}`);
  }
  if (params.slot) {
    sqlParams.push(params.slot);
    conditions.push(`LOWER(a.slot) = LOWER($${sqlParams.length})`);
  }
  if (params.style) {
    sqlParams.push(params.style);
    conditions.push(`LOWER(a.style) = LOWER($${sqlParams.length})`);
  }
  if (params.material) {
    sqlParams.push(params.material);
    conditions.push(`LOWER(a.material) = LOWER($${sqlParams.length})`);
  }
  if (params.vibe) {
    sqlParams.push(params.vibe);
    conditions.push(`LOWER(a.vibe) = LOWER($${sqlParams.length})`);
  }

  sqlParams.push(cfg.model);
  const modelParamIdx = sqlParams.length;
  conditions.push(`ae.embedding_model = $${modelParamIdx}`);

  let scoredRows: Array<{ asset: Asset; semanticScore: number }> = [];

  if (cap.pgvectorEnabled) {
    sqlParams.push(toPgVectorLiteral(qEmbed.vector));
    const vecParamIdx = sqlParams.length;
    conditions.push(`ae.embedding IS NOT NULL`);

    const pgRes = await query<Asset & { semantic_score: number }>(
      `SELECT a.*, u.name AS creator_name,
              (1 - (ae.embedding <=> $${vecParamIdx}::vector(384)))::double precision AS semantic_score
       FROM assets a
       LEFT JOIN users u ON u.id = a.created_by
       JOIN asset_embeddings ae ON ae.asset_id = a.id
       WHERE ${conditions.join(" AND ")}
       ORDER BY ae.embedding <=> $${vecParamIdx}::vector(384) ASC`,
      sqlParams
    );

    scoredRows = pgRes.rows.map((row) => {
      const { semantic_score, ...rest } = row;
      return {
        asset: rest as Asset,
        semanticScore: Number(semantic_score ?? 0),
      };
    });
  } else {
    const arrRes = await query<Asset & { embedding_array: number[] }>(
      `SELECT a.*, u.name AS creator_name, ae.embedding_array
       FROM assets a
       LEFT JOIN users u ON u.id = a.created_by
       JOIN asset_embeddings ae ON ae.asset_id = a.id
       WHERE ${conditions.join(" AND ")}`,
      sqlParams
    );

    scoredRows = arrRes.rows.map((row) => {
      const { embedding_array, ...rest } = row;
      const semanticScore = cosineSimilarityNormalized(
        qEmbed.vector,
        Array.isArray(embedding_array) ? embedding_array : []
      );
      return {
        asset: rest as Asset,
        semanticScore,
      };
    });
  }

  const queryTokens = params.search
    .toLowerCase()
    .split(/[^a-z0-9#]+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 2);

  const MIN_SEMANTIC_THRESHOLD = mode === "semantic" ? 0.24 : 0.25;

  const rankedAssets = scoredRows
    .map(({ asset, semanticScore }) => {
      const clampedSemantic = Math.max(0, Math.min(1, semanticScore));
      const keywordScore = computeLexicalScore(
        asset,
        queryTokens,
        params.search
      );
      const searchScore =
        mode === "semantic"
          ? clampedSemantic
          : keywordScore > 0
            ? Math.min(1, clampedSemantic * 0.72 + keywordScore * 0.35)
            : clampedSemantic;

      return {
        ...asset,
        semantic_score: Number(clampedSemantic.toFixed(4)),
        keyword_score: keywordScore,
        search_score: Number(searchScore.toFixed(4)),
      } satisfies Asset;
    })
    .filter((asset) => {
      if (mode === "semantic") {
        return (asset.semantic_score ?? 0) >= MIN_SEMANTIC_THRESHOLD;
      }
      return (
        (asset.semantic_score ?? 0) >= MIN_SEMANTIC_THRESHOLD ||
        (asset.keyword_score ?? 0) > 0
      );
    })
    .sort((a, b) => {
      const scoreDiff = (b.search_score ?? 0) - (a.search_score ?? 0);
      if (Math.abs(scoreDiff) > 0.0001) return scoreDiff;
      return (b.semantic_score ?? 0) - (a.semantic_score ?? 0);
    });

  const limited =
    typeof params.limit === "number" && params.limit > 0
      ? rankedAssets.slice(0, params.limit)
      : rankedAssets;

  const filters = await queryFacets();

  return {
    assets: limited,
    filters,
    searchMeta: {
      query: params.search,
      mode,
      backend: cap.pgvectorEnabled ? "pgvector" : "pg-array",
      embeddingProvider: qEmbed.provider,
      embeddingModel: qEmbed.model,
      embeddingDim: qEmbed.dim,
      totalMatched: limited.length,
      indexedCatalogCount: syncReport.status.indexedAssetsCount,
      latencyMs: Date.now() - start,
      autoIndexedCount: syncReport.indexedNow,
    },
  };
}
