import { getAssetBrowseSection } from "./browse-and-recommend";
import { query } from "./db";
import { ensureStudioSchema } from "./db-bootstrap";
import type { Asset, UserRole } from "./types";

export interface DailySeriesPoint {
  date: string;
  visits: number;
  uniqueVisitors: number;
  selections: number;
  outfits: number;
  generations: number;
}

export interface RouteVisitStat {
  path: string;
  visits: number;
  uniqueVisitors: number;
}

export interface CategoryUsageStat {
  key: string;
  label: string;
  assetCount: number;
  selectionCount: number;
  outfitCount: number;
  generationCount: number;
  totalInteractions: number;
}

export interface TopUsedAssetStat {
  id: string;
  name: string;
  image_url: string;
  category: string;
  slot: string;
  file_type: "image/png" | "image/webp";
  selectionCount: number;
  outfitCount: number;
  generationCount: number;
  totalInteractions: number;
  weightedScore: number;
}

export interface UserRetentionRow {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  avatar_color: string;
  is_active: boolean;
  created_at: string;
  last_active_at: string | null;
  active_days: number;
  visit_count: number;
  selection_count: number;
  outfit_count: number;
  generation_count: number;
  assets_uploaded_count: number;
  retention_stage: "Returning" | "Single Day" | "Registered Only";
}

export interface ProviderBreakdownStat {
  provider: string;
  total: number;
  completed: number;
  failed: number;
}

export interface StudioAnalyticsReport {
  rangeDays: 7 | 30 | 90;
  overview: {
    totalVisits: number;
    uniqueVisitors: number;
    signedInVisits: number;
    guestVisits: number;
    dau: number;
    wau: number;
    mau: number;
    totalUsers: number;
    newUsersInRange: number;
    totalActiveAssets: number;
    unusedAssetCount: number;
    totalSelections: number;
    totalOutfits: number;
    totalGenerations: number;
    completedGenerations: number;
  };
  retention: {
    returningVisitorsCount: number;
    singleDayVisitorsCount: number;
    returningVisitorsRatePct: number;
    multiDayBuckets: Array<{ label: string; count: number }>;
    userDay1Retention: {
      eligibleCount: number;
      retainedCount: number;
      ratePct: number;
    };
    userDay7Retention: {
      eligibleCount: number;
      retainedCount: number;
      ratePct: number;
    };
    users: UserRetentionRow[];
  };
  dailySeries: DailySeriesPoint[];
  topRoutes: RouteVisitStat[];
  assetUsage: {
    byCategory: CategoryUsageStat[];
    topAssets: TopUsedAssetStat[];
    unusedAssets: Array<{
      id: string;
      name: string;
      category: string;
      slot: string;
      image_url: string;
    }>;
    aiProviders: ProviderBreakdownStat[];
  };
}

function toIsoDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}

export async function getStudioAnalyticsReport(
  rangeDays: 7 | 30 | 90 = 30
): Promise<StudioAnalyticsReport> {
  await ensureStudioSchema();

  const [
    visitsSummaryRes,
    dauWauMauRes,
    visitorDaysRes,
    dailyVisitsRes,
    dailyEventsRes,
    dailyOutfitsRes,
    dailyGensRes,
    topRoutesRes,
    assetsRes,
    outfitAssetCountsRes,
    selectionCountsRes,
    generationRowsRes,
    providerStatsRes,
    userRetentionRes,
  ] = await Promise.all([
    query<{
      total_visits: number;
      unique_visitors: number;
      signed_in_visits: number;
      guest_visits: number;
    }>(
      `SELECT
         COUNT(*)::int AS total_visits,
         COUNT(DISTINCT COALESCE(user_id::text, visitor_key))::int AS unique_visitors,
         COUNT(*) FILTER (WHERE user_id IS NOT NULL)::int AS signed_in_visits,
         COUNT(*) FILTER (WHERE user_id IS NULL)::int AS guest_visits
       FROM site_visit_events
       WHERE created_at >= NOW() - ($1::int * INTERVAL '1 day')`,
      [rangeDays]
    ),
    query<{ dau: number; wau: number; mau: number }>(`
      WITH activity AS (
        SELECT COALESCE(user_id::text, visitor_key) AS actor, created_at FROM site_visit_events
        UNION ALL
        SELECT COALESCE(user_id::text, 'anon'), created_at FROM asset_usage_events WHERE user_id IS NOT NULL
        UNION ALL
        SELECT user_id::text, created_at FROM outfits WHERE user_id IS NOT NULL
        UNION ALL
        SELECT user_id::text, created_at FROM generations WHERE user_id IS NOT NULL
      )
      SELECT
        COUNT(DISTINCT actor) FILTER (WHERE created_at >= NOW() - INTERVAL '1 day')::int AS dau,
        COUNT(DISTINCT actor) FILTER (WHERE created_at >= NOW() - INTERVAL '7 days')::int AS wau,
        COUNT(DISTINCT actor) FILTER (WHERE created_at >= NOW() - INTERVAL '30 days')::int AS mau
      FROM activity
    `),
    query<{ actor: string; active_days: number }>(
      `SELECT
         COALESCE(user_id::text, visitor_key) AS actor,
         COUNT(DISTINCT DATE(created_at AT TIME ZONE 'UTC'))::int AS active_days
       FROM site_visit_events
       WHERE created_at >= NOW() - ($1::int * INTERVAL '1 day')
       GROUP BY COALESCE(user_id::text, visitor_key)`,
      [rangeDays]
    ),
    query<{
      day: string;
      visits: number;
      unique_visitors: number;
    }>(
      `SELECT
         TO_CHAR(DATE(created_at AT TIME ZONE 'UTC'), 'YYYY-MM-DD') AS day,
         COUNT(*)::int AS visits,
         COUNT(DISTINCT COALESCE(user_id::text, visitor_key))::int AS unique_visitors
       FROM site_visit_events
       WHERE created_at >= NOW() - ($1::int * INTERVAL '1 day')
       GROUP BY DATE(created_at AT TIME ZONE 'UTC')`,
      [rangeDays]
    ),
    query<{ day: string; count: number }>(
      `SELECT
         TO_CHAR(DATE(created_at AT TIME ZONE 'UTC'), 'YYYY-MM-DD') AS day,
         COUNT(*)::int AS count
       FROM asset_usage_events
       WHERE created_at >= NOW() - ($1::int * INTERVAL '1 day')
       GROUP BY DATE(created_at AT TIME ZONE 'UTC')`,
      [rangeDays]
    ),
    query<{ day: string; count: number }>(
      `SELECT
         TO_CHAR(DATE(created_at AT TIME ZONE 'UTC'), 'YYYY-MM-DD') AS day,
         COUNT(*)::int AS count
       FROM outfits
       WHERE is_archived = FALSE
         AND created_at >= NOW() - ($1::int * INTERVAL '1 day')
       GROUP BY DATE(created_at AT TIME ZONE 'UTC')`,
      [rangeDays]
    ),
    query<{ day: string; count: number }>(
      `SELECT
         TO_CHAR(DATE(created_at AT TIME ZONE 'UTC'), 'YYYY-MM-DD') AS day,
         COUNT(*)::int AS count
       FROM generations
       WHERE created_at >= NOW() - ($1::int * INTERVAL '1 day')
       GROUP BY DATE(created_at AT TIME ZONE 'UTC')`,
      [rangeDays]
    ),
    query<{ path: string; visits: number; unique_visitors: number }>(
      `SELECT
         path,
         COUNT(*)::int AS visits,
         COUNT(DISTINCT COALESCE(user_id::text, visitor_key))::int AS unique_visitors
       FROM site_visit_events
       WHERE created_at >= NOW() - ($1::int * INTERVAL '1 day')
       GROUP BY path
       ORDER BY visits DESC
       LIMIT 10`,
      [rangeDays]
    ),
    query<Asset>(`SELECT * FROM assets WHERE is_archived = FALSE`),
    query<{ asset_id: string; count: number }>(`
      SELECT oa.asset_id, COUNT(*)::int AS count
      FROM outfit_assets oa
      INNER JOIN outfits o ON o.id = oa.outfit_id
      WHERE o.is_archived = FALSE
      GROUP BY oa.asset_id
    `),
    query<{ asset_id: string; count: number }>(`
      SELECT asset_id, COUNT(*)::int AS count
      FROM asset_usage_events
      GROUP BY asset_id
    `),
    query<{ status: string; reference_asset_ids: string[] }>(`
      SELECT status, reference_asset_ids
      FROM generations
    `),
    query<{
      provider: string;
      total: number;
      completed: number;
      failed: number;
    }>(`
      SELECT
        provider,
        COUNT(*)::int AS total,
        COUNT(*) FILTER (WHERE status = 'completed')::int AS completed,
        COUNT(*) FILTER (WHERE status = 'failed')::int AS failed
      FROM generations
      GROUP BY provider
      ORDER BY total DESC
    `),
    query<{
      id: string;
      name: string;
      email: string;
      role: UserRole;
      avatar_color: string;
      is_active: boolean;
      created_at: Date;
      last_login_at: Date | null;
      visit_count: number;
      selection_count: number;
      outfit_count: number;
      generation_count: number;
      assets_uploaded_count: number;
      active_days: number;
      last_active_at: Date | null;
      eligible_d1: boolean;
      retained_d1: boolean;
      eligible_d7: boolean;
      retained_d7: boolean;
      is_new_in_range: boolean;
    }>(
      `
      WITH user_activity_days AS (
        SELECT user_id, DATE(created_at AT TIME ZONE 'UTC') AS d, created_at FROM site_visit_events WHERE user_id IS NOT NULL
        UNION ALL
        SELECT user_id, DATE(created_at AT TIME ZONE 'UTC') AS d, created_at FROM asset_usage_events WHERE user_id IS NOT NULL
        UNION ALL
        SELECT user_id, DATE(created_at AT TIME ZONE 'UTC') AS d, created_at FROM outfits WHERE user_id IS NOT NULL AND is_archived = FALSE
        UNION ALL
        SELECT user_id, DATE(created_at AT TIME ZONE 'UTC') AS d, created_at FROM generations WHERE user_id IS NOT NULL
      )
      SELECT
        u.id, u.name, u.email, u.role, u.avatar_color, u.is_active,
        u.created_at, u.last_login_at,
        COALESCE((SELECT COUNT(*)::int FROM site_visit_events v WHERE v.user_id = u.id), 0) AS visit_count,
        COALESCE((SELECT COUNT(*)::int FROM asset_usage_events e WHERE e.user_id = u.id), 0) AS selection_count,
        COALESCE((SELECT COUNT(*)::int FROM outfits o WHERE o.user_id = u.id AND o.is_archived = FALSE), 0) AS outfit_count,
        COALESCE((SELECT COUNT(*)::int FROM generations g WHERE g.user_id = u.id), 0) AS generation_count,
        COALESCE((SELECT COUNT(*)::int FROM assets a WHERE a.created_by = u.id AND a.is_archived = FALSE), 0) AS assets_uploaded_count,
        COALESCE((SELECT COUNT(DISTINCT d)::int FROM user_activity_days ua WHERE ua.user_id = u.id), 0) AS active_days,
        GREATEST(
          u.last_login_at,
          (SELECT MAX(created_at) FROM user_activity_days ua WHERE ua.user_id = u.id)
        ) AS last_active_at,
        (u.created_at <= NOW() - INTERVAL '1 day') AS eligible_d1,
        EXISTS(
          SELECT 1 FROM user_activity_days ua
          WHERE ua.user_id = u.id
            AND ua.d > DATE(u.created_at AT TIME ZONE 'UTC')
        ) AS retained_d1,
        (u.created_at <= NOW() - INTERVAL '7 days') AS eligible_d7,
        EXISTS(
          SELECT 1 FROM user_activity_days ua
          WHERE ua.user_id = u.id
            AND ua.d >= DATE(u.created_at AT TIME ZONE 'UTC') + 7
        ) AS retained_d7,
        (u.created_at >= NOW() - ($1::int * INTERVAL '1 day')) AS is_new_in_range
      FROM users u
      ORDER BY active_days DESC, u.created_at DESC
    `,
      [rangeDays]
    ),
  ]);

  // Build daily series map across full window
  const visitMap = new Map(dailyVisitsRes.rows.map((r) => [r.day, r]));
  const selMap = new Map(dailyEventsRes.rows.map((r) => [r.day, r.count]));
  const outfitDayMap = new Map(dailyOutfitsRes.rows.map((r) => [r.day, r.count]));
  const genDayMap = new Map(dailyGensRes.rows.map((r) => [r.day, r.count]));

  const dailySeries: DailySeriesPoint[] = [];
  const todayUtc = new Date();
  for (let i = rangeDays - 1; i >= 0; i--) {
    const dt = new Date(
      Date.UTC(
        todayUtc.getUTCFullYear(),
        todayUtc.getUTCMonth(),
        todayUtc.getUTCDate() - i
      )
    );
    const key = toIsoDate(dt);
    const v = visitMap.get(key);
    dailySeries.push({
      date: key,
      visits: v?.visits ?? 0,
      uniqueVisitors: v?.unique_visitors ?? 0,
      selections: selMap.get(key) ?? 0,
      outfits: outfitDayMap.get(key) ?? 0,
      generations: genDayMap.get(key) ?? 0,
    });
  }

  // Multi-day visitor buckets & retention rate
  let returningVisitorsCount = 0;
  let singleDayVisitorsCount = 0;
  const buckets = { one: 0, twoThree: 0, fourSeven: 0, eightPlus: 0 };

  for (const row of visitorDaysRes.rows) {
    if (row.active_days >= 2) returningVisitorsCount += 1;
    else singleDayVisitorsCount += 1;

    if (row.active_days <= 1) buckets.one += 1;
    else if (row.active_days <= 3) buckets.twoThree += 1;
    else if (row.active_days <= 7) buckets.fourSeven += 1;
    else buckets.eightPlus += 1;
  }

  const totalUniquePeriod = returningVisitorsCount + singleDayVisitorsCount;
  const returningVisitorsRatePct =
    totalUniquePeriod > 0
      ? Number(((returningVisitorsCount / totalUniquePeriod) * 100).toFixed(1))
      : 0;

  // Per-asset and per-category usage breakdown
  const outfitCountById = new Map(
    outfitAssetCountsRes.rows.map((r) => [r.asset_id, r.count])
  );
  const selectionCountById = new Map(
    selectionCountsRes.rows.map((r) => [r.asset_id, r.count])
  );
  const genCountById = new Map<string, number>();
  let completedGenerations = 0;
  for (const gen of generationRowsRes.rows) {
    if (gen.status === "completed") completedGenerations += 1;
    for (const id of new Set(gen.reference_asset_ids ?? [])) {
      genCountById.set(id, (genCountById.get(id) ?? 0) + 1);
    }
  }

  const categoryMap = new Map<string, CategoryUsageStat>();
  const topAssets: TopUsedAssetStat[] = [];
  const unusedAssets: StudioAnalyticsReport["assetUsage"]["unusedAssets"] = [];

  for (const asset of assetsRes.rows) {
    const section = getAssetBrowseSection(asset);
    const sel = selectionCountById.get(asset.id) ?? 0;
    const out = outfitCountById.get(asset.id) ?? 0;
    const gen = genCountById.get(asset.id) ?? 0;
    const totalInteractions = sel + out + gen;
    const weightedScore = Number((sel * 1 + out * 3 + gen * 2.5).toFixed(1));

    const catStat = categoryMap.get(section.key) ?? {
      key: section.key,
      label: section.title,
      assetCount: 0,
      selectionCount: 0,
      outfitCount: 0,
      generationCount: 0,
      totalInteractions: 0,
    };
    catStat.assetCount += 1;
    catStat.selectionCount += sel;
    catStat.outfitCount += out;
    catStat.generationCount += gen;
    catStat.totalInteractions += totalInteractions;
    categoryMap.set(section.key, catStat);

    topAssets.push({
      id: asset.id,
      name: asset.name,
      image_url: asset.image_url,
      category: asset.category,
      slot: asset.slot,
      file_type: asset.file_type,
      selectionCount: sel,
      outfitCount: out,
      generationCount: gen,
      totalInteractions,
      weightedScore,
    });

    if (totalInteractions === 0) {
      unusedAssets.push({
        id: asset.id,
        name: asset.name,
        category: asset.category,
        slot: asset.slot,
        image_url: asset.image_url,
      });
    }
  }

  topAssets.sort((a, b) => {
    if (b.weightedScore !== a.weightedScore) {
      return b.weightedScore - a.weightedScore;
    }
    return b.totalInteractions - a.totalInteractions;
  });

  const byCategory = Array.from(categoryMap.values()).sort((a, b) => {
    if (b.totalInteractions !== a.totalInteractions) {
      return b.totalInteractions - a.totalInteractions;
    }
    return b.assetCount - a.assetCount;
  });

  // Registered user retention cohorts
  let eligibleD1 = 0;
  let retainedD1 = 0;
  let eligibleD7 = 0;
  let retainedD7 = 0;
  let newUsersInRange = 0;

  const users: UserRetentionRow[] = userRetentionRes.rows.map((u) => {
    if (u.is_new_in_range) newUsersInRange += 1;
    if (u.eligible_d1) {
      eligibleD1 += 1;
      if (u.retained_d1) retainedD1 += 1;
    }
    if (u.eligible_d7) {
      eligibleD7 += 1;
      if (u.retained_d7) retainedD7 += 1;
    }

    const stage: UserRetentionRow["retention_stage"] =
      u.active_days >= 2
        ? "Returning"
        : u.active_days === 1
          ? "Single Day"
          : "Registered Only";

    return {
      id: u.id,
      name: u.name,
      email: u.email,
      role: u.role,
      avatar_color: u.avatar_color,
      is_active: u.is_active,
      created_at: u.created_at.toISOString(),
      last_active_at: u.last_active_at ? u.last_active_at.toISOString() : null,
      active_days: u.active_days,
      visit_count: u.visit_count,
      selection_count: u.selection_count,
      outfit_count: u.outfit_count,
      generation_count: u.generation_count,
      assets_uploaded_count: u.assets_uploaded_count,
      retention_stage: stage,
    };
  });

  const vSummary = visitsSummaryRes.rows[0] ?? {
    total_visits: 0,
    unique_visitors: 0,
    signed_in_visits: 0,
    guest_visits: 0,
  };
  const dSummary = dauWauMauRes.rows[0] ?? { dau: 0, wau: 0, mau: 0 };

  const totalSelections = Array.from(selectionCountById.values()).reduce(
    (sum, c) => sum + c,
    0
  );
  const totalOutfits = Array.from(outfitCountById.values()).length > 0
    ? (
        await query<{ count: number }>(
          `SELECT COUNT(*)::int AS count FROM outfits WHERE is_archived = FALSE`
        )
      ).rows[0]?.count ?? 0
    : 0;

  return {
    rangeDays,
    overview: {
      totalVisits: vSummary.total_visits,
      uniqueVisitors: vSummary.unique_visitors,
      signedInVisits: vSummary.signed_in_visits,
      guestVisits: vSummary.guest_visits,
      dau: dSummary.dau,
      wau: dSummary.wau,
      mau: dSummary.mau,
      totalUsers: users.length,
      newUsersInRange,
      totalActiveAssets: assetsRes.rows.length,
      unusedAssetCount: unusedAssets.length,
      totalSelections,
      totalOutfits,
      totalGenerations: generationRowsRes.rows.length,
      completedGenerations,
    },
    retention: {
      returningVisitorsCount,
      singleDayVisitorsCount,
      returningVisitorsRatePct,
      multiDayBuckets: [
        { label: "1 Day", count: buckets.one },
        { label: "2–3 Days", count: buckets.twoThree },
        { label: "4–7 Days", count: buckets.fourSeven },
        { label: "8+ Days", count: buckets.eightPlus },
      ],
      userDay1Retention: {
        eligibleCount: eligibleD1,
        retainedCount: retainedD1,
        ratePct:
          eligibleD1 > 0
            ? Number(((retainedD1 / eligibleD1) * 100).toFixed(1))
            : 0,
      },
      userDay7Retention: {
        eligibleCount: eligibleD7,
        retainedCount: retainedD7,
        ratePct:
          eligibleD7 > 0
            ? Number(((retainedD7 / eligibleD7) * 100).toFixed(1))
            : 0,
      },
      users,
    },
    dailySeries,
    topRoutes: topRoutesRes.rows.map((r) => ({
      path: r.path,
      visits: r.visits,
      uniqueVisitors: r.unique_visitors,
    })),
    assetUsage: {
      byCategory,
      topAssets: topAssets.slice(0, 12),
      unusedAssets: unusedAssets.slice(0, 12),
      aiProviders: providerStatsRes.rows,
    },
  };
}
