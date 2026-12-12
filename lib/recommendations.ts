import {
  buildLearnedInterestProfile,
  type AssetUsageStats,
  type UserRecommendationContext,
} from "./browse-and-recommend";
import { query } from "./db";
import { ensureStudioSchema } from "./db-bootstrap";
import type { Asset, LearnedInterestProfile, UserProfile } from "./types";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function getOrCreateStats(
  map: Record<string, AssetUsageStats>,
  assetId: string
): AssetUsageStats {
  if (!map[assetId]) {
    map[assetId] = {
      usageCount: 0,
      outfitCount: 0,
      generationCount: 0,
      selectionCount: 0,
      weightedUsage: 0,
      lastUsedAt: null,
      coCounts: {},
    };
  }
  return map[assetId];
}

function updateLastUsed(stats: AssetUsageStats, timestamp: Date | string) {
  const iso =
    typeof timestamp === "string"
      ? new Date(timestamp).toISOString()
      : timestamp.toISOString();
  if (!stats.lastUsedAt || iso > stats.lastUsedAt) {
    stats.lastUsedAt = iso;
  }
}

function addCoOccurrenceWeights(
  map: Record<string, AssetUsageStats>,
  ids: string[],
  weight = 1
) {
  const unique = Array.from(new Set(ids));
  for (let i = 0; i < unique.length; i++) {
    const aStats = getOrCreateStats(map, unique[i]);
    for (let j = 0; j < unique.length; j++) {
      if (i === j) continue;
      const partnerId = unique[j];
      aStats.coCounts[partnerId] = (aStats.coCounts[partnerId] ?? 0) + weight;
    }
  }
}

function applyRecencyBoosts(
  map: Record<string, AssetUsageStats>,
  nowMs: number
) {
  for (const stats of Object.values(map)) {
    if (stats.lastUsedAt) {
      const ageDays = Math.max(
        0,
        (nowMs - new Date(stats.lastUsedAt).getTime()) / (1000 * 60 * 60 * 24)
      );
      if (ageDays <= 7) {
        stats.recencyBoost = Number(((7 - ageDays) * 0.7).toFixed(2));
      }
    }
  }
}

function buildUsageMapsFromRows(
  outfitRows: Array<{
    outfit_id: string;
    user_id: string | null;
    asset_id: string;
    added_at: Date;
  }>,
  genRows: Array<{
    id: string;
    user_id: string | null;
    status: string;
    reference_asset_ids: string[];
    created_at: Date;
  }>,
  eventRows: Array<{
    user_id: string | null;
    asset_id: string;
    co_asset_ids: string[];
    created_at: Date;
  }>,
  targetUserId?: string | null
): {
  globalUsageMap: Record<string, AssetUsageStats>;
  personalUsageMap: Record<string, AssetUsageStats>;
  personalActivityCounts: {
    outfitsCount: number;
    generationsCount: number;
    selectionsCount: number;
  };
} {
  const globalUsageMap: Record<string, AssetUsageStats> = {};
  const personalUsageMap: Record<string, AssetUsageStats> = {};

  const addToTargets = (
    rowUserId: string | null,
    fn: (target: Record<string, AssetUsageStats>) => void
  ) => {
    fn(globalUsageMap);
    if (targetUserId && rowUserId === targetUserId) {
      fn(personalUsageMap);
    }
  };

  // 1. Saved Outfits
  const globalOutfitGroups = new Map<string, string[]>();
  const personalOutfitGroups = new Map<string, string[]>();
  const personalOutfitIds = new Set<string>();

  for (const row of outfitRows) {
    addToTargets(row.user_id, (target) => {
      const stats = getOrCreateStats(target, row.asset_id);
      stats.outfitCount += 1;
      stats.usageCount += 1;
      stats.weightedUsage += 3;
      updateLastUsed(stats, row.added_at);
    });

    const gGroup = globalOutfitGroups.get(row.outfit_id) ?? [];
    gGroup.push(row.asset_id);
    globalOutfitGroups.set(row.outfit_id, gGroup);

    if (targetUserId && row.user_id === targetUserId) {
      personalOutfitIds.add(row.outfit_id);
      const pGroup = personalOutfitGroups.get(row.outfit_id) ?? [];
      pGroup.push(row.asset_id);
      personalOutfitGroups.set(row.outfit_id, pGroup);
    }
  }

  for (const group of globalOutfitGroups.values()) {
    addCoOccurrenceWeights(globalUsageMap, group, 3);
  }
  for (const group of personalOutfitGroups.values()) {
    addCoOccurrenceWeights(personalUsageMap, group, 3);
  }

  // 2. AI Generations
  let personalGenerationsCount = 0;
  for (const gen of genRows) {
    const refs = Array.from(new Set(gen.reference_asset_ids ?? []));
    const weight = gen.status === "completed" ? 2.5 : 0.75;
    if (targetUserId && gen.user_id === targetUserId) {
      personalGenerationsCount += 1;
    }

    addToTargets(gen.user_id, (target) => {
      for (const assetId of refs) {
        const stats = getOrCreateStats(target, assetId);
        stats.generationCount += 1;
        stats.usageCount += 1;
        stats.weightedUsage += weight;
        updateLastUsed(stats, gen.created_at);
      }
      if (refs.length > 1) {
        addCoOccurrenceWeights(
          target,
          refs,
          gen.status === "completed" ? 2 : 1
        );
      }
    });
  }

  // 3. Builder Selection Telemetry Events
  let personalSelectionsCount = 0;
  for (const ev of eventRows) {
    if (targetUserId && ev.user_id === targetUserId) {
      personalSelectionsCount += 1;
    }

    addToTargets(ev.user_id, (target) => {
      const stats = getOrCreateStats(target, ev.asset_id);
      stats.selectionCount += 1;
      stats.usageCount += 1;
      stats.weightedUsage += 1;
      updateLastUsed(stats, ev.created_at);

      const partners = Array.from(new Set(ev.co_asset_ids ?? [])).filter(
        (id) => id !== ev.asset_id
      );
      for (const partnerId of partners) {
        stats.coCounts[partnerId] = (stats.coCounts[partnerId] ?? 0) + 1;
        const partnerStats = getOrCreateStats(target, partnerId);
        partnerStats.coCounts[ev.asset_id] =
          (partnerStats.coCounts[ev.asset_id] ?? 0) + 1;
      }
    });
  }

  const nowMs = Date.now();
  applyRecencyBoosts(globalUsageMap, nowMs);
  applyRecencyBoosts(personalUsageMap, nowMs);

  return {
    globalUsageMap,
    personalUsageMap,
    personalActivityCounts: {
      outfitsCount: personalOutfitIds.size,
      generationsCount: personalGenerationsCount,
      selectionsCount: personalSelectionsCount,
    },
  };
}

/**
 * Loads studio-wide usage stats plus personalized usage stats and learned taste
 * profile for the active user (if signed in).
 */
export async function getPersonalizedUsageBundle(
  assets: Asset[],
  user?: UserProfile | null
): Promise<{
  globalUsageMap: Record<string, AssetUsageStats>;
  userContext: UserRecommendationContext | null;
  learnedInterests: LearnedInterestProfile | null;
  personalActivityCounts: {
    outfitsCount: number;
    generationsCount: number;
    selectionsCount: number;
  };
}> {
  await ensureStudioSchema();

  const [outfitRowsRes, genRowsRes, eventRowsRes] = await Promise.all([
    query<{
      outfit_id: string;
      user_id: string | null;
      asset_id: string;
      added_at: Date;
    }>(`
      SELECT oa.outfit_id, o.user_id, oa.asset_id, oa.added_at
      FROM outfit_assets oa
      INNER JOIN outfits o ON o.id = oa.outfit_id
      WHERE o.is_archived = FALSE
    `),
    query<{
      id: string;
      user_id: string | null;
      status: string;
      reference_asset_ids: string[];
      created_at: Date;
    }>(`
      SELECT id, user_id, status, reference_asset_ids, created_at
      FROM generations
      ORDER BY created_at DESC
      LIMIT 500
    `),
    query<{
      user_id: string | null;
      asset_id: string;
      co_asset_ids: string[];
      created_at: Date;
    }>(`
      SELECT user_id, asset_id, co_asset_ids, created_at
      FROM asset_usage_events
      ORDER BY created_at DESC
      LIMIT 1000
    `),
  ]);

  const { globalUsageMap, personalUsageMap, personalActivityCounts } =
    buildUsageMapsFromRows(
      outfitRowsRes.rows,
      genRowsRes.rows,
      eventRowsRes.rows,
      user?.id
    );

  if (!user) {
    return {
      globalUsageMap,
      userContext: null,
      learnedInterests: null,
      personalActivityCounts,
    };
  }

  const learnedInterests = buildLearnedInterestProfile(assets, personalUsageMap);
  const userContext: UserRecommendationContext = {
    userId: user.id,
    userName: user.name,
    preferences: {
      preferred_styles: user.preferred_styles ?? [],
      preferred_vibes: user.preferred_vibes ?? [],
      preferred_colors: user.preferred_colors ?? [],
      preferred_materials: user.preferred_materials ?? [],
      preferred_categories: user.preferred_categories ?? [],
    },
    personalUsageMap,
    learnedInterests,
  };

  return {
    globalUsageMap,
    userContext,
    learnedInterests,
    personalActivityCounts,
  };
}

export async function recordAssetSelectionEvent(input: {
  assetId: string;
  selectedIds?: string[];
  userId?: string | null;
}): Promise<boolean> {
  const assetId = String(input.assetId ?? "").trim();
  if (!UUID_REGEX.test(assetId)) {
    throw new Error("Invalid asset ID.");
  }

  await ensureStudioSchema();

  const coAssetIds = Array.from(
    new Set(
      (input.selectedIds ?? [])
        .map((id) => String(id).trim())
        .filter((id) => UUID_REGEX.test(id) && id !== assetId)
    )
  );

  const exists = await query<{ id: string }>(
    `SELECT id FROM assets WHERE id = $1 AND is_archived = FALSE`,
    [assetId]
  );
  if (exists.rows.length === 0) {
    return false;
  }

  await query(
    `INSERT INTO asset_usage_events (user_id, asset_id, event_type, co_asset_ids)
     VALUES ($1, $2, 'select', $3)`,
    [input.userId ?? null, assetId, coAssetIds]
  );
  return true;
}
