import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { scoreAssetsForRecommendations } from "@/lib/browse-and-recommend";
import { query } from "@/lib/db";
import { ensureStudioSchema } from "@/lib/db-bootstrap";
import {
  getPersonalizedUsageBundle,
  recordAssetSelectionEvent,
} from "@/lib/recommendations";
import type { Asset } from "@/lib/types";

export async function GET(request: Request) {
  try {
    await ensureStudioSchema();
    const { searchParams } = new URL(request.url);
    const rawSelected = searchParams.get("selectedIds") ?? "";
    const selectedIds = rawSelected
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);

    const [assetsRes, user] = await Promise.all([
      query<Asset>(`SELECT * FROM assets WHERE is_archived = FALSE`),
      getCurrentUser(),
    ]);

    const bundle = await getPersonalizedUsageBundle(assetsRes.rows, user);
    const selectedSet = new Set(selectedIds);
    const selectedAssets = assetsRes.rows.filter((a) => selectedSet.has(a.id));

    const recommendations = scoreAssetsForRecommendations(
      assetsRes.rows,
      bundle.globalUsageMap,
      selectedAssets,
      bundle.userContext
    );

    return NextResponse.json({
      usageMap: bundle.globalUsageMap,
      userContext: bundle.userContext,
      recommendations: {
        overallTopPicks: recommendations.overallTopPicks.slice(0, 18),
        scoresById: recommendations.scoresById,
      },
    });
  } catch (error) {
    console.error("GET /api/recommendations error:", error);
    const message =
      error instanceof Error
        ? error.message
        : "Failed to load recommendations";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      assetId?: string;
      selectedIds?: string[];
    };

    if (!body.assetId) {
      return NextResponse.json(
        { error: "assetId is required." },
        { status: 400 }
      );
    }

    const user = await getCurrentUser();
    const recorded = await recordAssetSelectionEvent({
      assetId: body.assetId,
      selectedIds: Array.isArray(body.selectedIds) ? body.selectedIds : [],
      userId: user?.id ?? null,
    });

    const assetsRes = await query<Asset>(
      `SELECT * FROM assets WHERE is_archived = FALSE`
    );
    const bundle = await getPersonalizedUsageBundle(assetsRes.rows, user);

    return NextResponse.json(
      {
        recorded,
        usageMap: bundle.globalUsageMap,
        userContext: bundle.userContext,
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("POST /api/recommendations error:", error);
    const message =
      error instanceof Error
        ? error.message
        : "Failed to record recommendation usage event";
    const status = message.includes("Invalid asset") ? 400 : 500;
    return NextResponse.json({ error: message }, { status });
  }
}
