import { NextResponse } from "next/server";
import {
  getUserById,
  normalizeStringList,
  requireAuthenticatedUser,
} from "@/lib/auth";
import { query } from "@/lib/db";
import { ensureStudioSchema } from "@/lib/db-bootstrap";
import { getPersonalizedUsageBundle } from "@/lib/recommendations";
import type { Asset, Generation, Outfit } from "@/lib/types";

export async function GET() {
  try {
    const auth = await requireAuthenticatedUser();
    if (auth.errorResponse) return auth.errorResponse;

    await ensureStudioSchema();
    const user = auth.user;

    const [assetsRes, outfitsRes, gensRes, contributedRes] = await Promise.all([
      query<Asset>(`SELECT * FROM assets WHERE is_archived = FALSE`),
      query<Outfit>(
        `SELECT * FROM outfits
         WHERE is_archived = FALSE AND user_id = $1
         ORDER BY created_at DESC LIMIT 8`,
        [user.id]
      ),
      query<Generation>(
        `SELECT * FROM generations
         WHERE user_id = $1
         ORDER BY created_at DESC LIMIT 8`,
        [user.id]
      ),
      query<{ count: number }>(
        `SELECT COUNT(*)::int AS count FROM assets WHERE created_by = $1 AND is_archived = FALSE`,
        [user.id]
      ),
    ]);

    const bundle = await getPersonalizedUsageBundle(assetsRes.rows, user);

    return NextResponse.json({
      user,
      activityStats: {
        ...bundle.personalActivityCounts,
        assetsContributedCount: contributedRes.rows[0]?.count ?? 0,
        uniqueAssetsUsedCount: Object.keys(
          bundle.userContext?.personalUsageMap ?? {}
        ).length,
      },
      learnedInterests: bundle.learnedInterests,
      recentOutfits: outfitsRes.rows,
      recentGenerations: gensRes.rows,
    });
  } catch (error) {
    console.error("GET /api/profile error:", error);
    const message =
      error instanceof Error ? error.message : "Failed to load profile";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  try {
    const auth = await requireAuthenticatedUser();
    if (auth.errorResponse) return auth.errorResponse;

    const body = (await request.json()) as Record<string, unknown>;
    const updates: string[] = [];
    const values: unknown[] = [];

    const addUpdate = (col: string, val: unknown) => {
      values.push(val);
      updates.push(`${col} = $${values.length}`);
    };

    if (typeof body.name === "string") {
      const trimmed = body.name.trim();
      if (trimmed.length < 2) {
        return NextResponse.json(
          { error: "Name must be at least 2 characters." },
          { status: 400 }
        );
      }
      addUpdate("name", trimmed);
    }

    if (typeof body.bio === "string") {
      addUpdate("bio", body.bio.trim().slice(0, 300));
    }

    if (
      typeof body.avatar_color === "string" &&
      /^#[0-9a-fA-F]{6}$/.test(body.avatar_color.trim())
    ) {
      addUpdate("avatar_color", body.avatar_color.trim());
    }

    if (body.preferred_styles !== undefined) {
      addUpdate("preferred_styles", normalizeStringList(body.preferred_styles));
    }
    if (body.preferred_vibes !== undefined) {
      addUpdate("preferred_vibes", normalizeStringList(body.preferred_vibes));
    }
    if (body.preferred_colors !== undefined) {
      addUpdate("preferred_colors", normalizeStringList(body.preferred_colors));
    }
    if (body.preferred_materials !== undefined) {
      addUpdate(
        "preferred_materials",
        normalizeStringList(body.preferred_materials)
      );
    }
    if (body.preferred_categories !== undefined) {
      addUpdate(
        "preferred_categories",
        normalizeStringList(body.preferred_categories).map((c) => c.toLowerCase())
      );
    }

    if (updates.length === 0) {
      return NextResponse.json(
        { error: "No profile fields provided to update." },
        { status: 400 }
      );
    }

    values.push(auth.user.id);
    await query(
      `UPDATE users SET ${updates.join(", ")} WHERE id = $${values.length}`,
      values
    );

    const updated = await getUserById(auth.user.id);
    return NextResponse.json({ user: updated });
  } catch (error) {
    console.error("PATCH /api/profile error:", error);
    const message =
      error instanceof Error ? error.message : "Failed to update profile";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
