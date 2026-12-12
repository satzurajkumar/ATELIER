import { NextResponse } from "next/server";
import { getCurrentUser, requireAuthenticatedUser } from "@/lib/auth";
import { query, withTransaction } from "@/lib/db";
import { ensureStudioSchema } from "@/lib/db-bootstrap";
import { isValidUuid, type Outfit, type OutfitAssetItem } from "@/lib/types";

interface OutfitRow extends Outfit {
  items: OutfitAssetItem[];
}

export async function GET() {
  try {
    await ensureStudioSchema();
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ outfits: [] });
    }

    const result = await query<OutfitRow>(
      `
      SELECT
        o.*,
        COALESCE(
          json_agg(
            json_build_object(
              'outfit_id', oa.outfit_id,
              'asset_id', oa.asset_id,
              'slot_used', oa.slot_used,
              'z_index', oa.z_index,
              'transform', oa.transform,
              'added_at', oa.added_at,
              'asset', row_to_json(a)
            )
            ORDER BY oa.z_index ASC, oa.added_at ASC
          ) FILTER (WHERE oa.asset_id IS NOT NULL),
          '[]'::json
        ) AS assets
      FROM outfits o
      LEFT JOIN outfit_assets oa ON oa.outfit_id = o.id
      LEFT JOIN assets a ON a.id = oa.asset_id
      WHERE o.is_archived = FALSE
        AND (o.user_id = $1 OR ($2 = 'admin' AND o.user_id IS NULL))
      GROUP BY o.id
      ORDER BY o.created_at DESC
    `,
      [user.id, user.role]
    );

    return NextResponse.json({ outfits: result.rows });
  } catch (error) {
    console.error("GET /api/outfits error:", error);
    const message =
      error instanceof Error ? error.message : "Failed to fetch outfits";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

interface CreateOutfitAssetInput {
  asset_id: string;
  slot_used: string;
  z_index?: number;
  transform?: Record<string, unknown>;
}

export async function POST(request: Request) {
  try {
    const auth = await requireAuthenticatedUser();
    if (auth.errorResponse) return auth.errorResponse;

    await ensureStudioSchema();
    const body = (await request.json()) as {
      title?: string;
      compiled_prompt?: string;
      notes?: string;
      assets?: CreateOutfitAssetInput[];
    };

    const title = body.title?.trim();
    if (!title) {
      return NextResponse.json(
        { error: "Outfit title is required." },
        { status: 400 }
      );
    }

    const items = Array.isArray(body.assets) ? body.assets : [];
    if (items.length === 0) {
      return NextResponse.json(
        { error: "Select at least one asset before saving an outfit." },
        { status: 400 }
      );
    }

    for (const item of items) {
      if (!isValidUuid(item?.asset_id)) {
        return NextResponse.json(
          { error: "Each outfit asset must have a valid UUID asset_id." },
          { status: 400 }
        );
      }
      if (typeof item?.slot_used !== "string" || !item.slot_used.trim()) {
        return NextResponse.json(
          { error: "Each outfit asset must include a non-empty slot_used." },
          { status: 400 }
        );
      }
    }

    const uniqueAssetIds = Array.from(
      new Set(items.map((item) => item.asset_id.trim()))
    );
    const existingAssetsRes = await query<{ id: string }>(
      `SELECT id FROM assets WHERE id = ANY($1::uuid[]) AND is_archived = FALSE`,
      [uniqueAssetIds]
    );
    if (existingAssetsRes.rows.length !== uniqueAssetIds.length) {
      return NextResponse.json(
        { error: "One or more selected assets were not found or are archived." },
        { status: 400 }
      );
    }

    const outfit = await withTransaction(async (client) => {
      const outfitRes = await client.query<Outfit>(
        `INSERT INTO outfits (user_id, title, compiled_prompt, notes)
         VALUES ($1, $2, $3, $4)
         RETURNING *`,
        [
          auth.user.id,
          title,
          body.compiled_prompt?.trim() || null,
          body.notes?.trim() || null,
        ]
      );
      const created = outfitRes.rows[0];

      for (const [index, item] of items.entries()) {
        await client.query(
          `INSERT INTO outfit_assets (outfit_id, asset_id, slot_used, z_index, transform)
           VALUES ($1, $2, $3, $4, $5)
           ON CONFLICT (outfit_id, asset_id) DO UPDATE
             SET slot_used = EXCLUDED.slot_used,
                 z_index = EXCLUDED.z_index`,
          [
            created.id,
            item.asset_id.trim(),
            item.slot_used.trim().toLowerCase(),
            item.z_index ?? index,
            JSON.stringify(item.transform ?? {}),
          ]
        );
      }

      return created;
    });

    return NextResponse.json({ outfit }, { status: 201 });
  } catch (error) {
    console.error("POST /api/outfits error:", error);
    const message =
      error instanceof Error ? error.message : "Failed to save outfit";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
