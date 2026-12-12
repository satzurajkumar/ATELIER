import { NextResponse } from "next/server";
import { requireUserRole } from "@/lib/auth";
import { query, withTransaction } from "@/lib/db";
import { ensureStudioSchema } from "@/lib/db-bootstrap";
import { syncAssetEmbedding } from "@/lib/semantic-search";
import { deleteUploadedAssetFile } from "@/lib/storage";
import {
  ASSET_CATEGORIES,
  canEditAssetRecord,
  canPermanentlyDeleteAsset,
  parseTagsValue,
  type Asset,
  type AssetCategory,
} from "@/lib/types";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await requireUserRole(["admin", "contributor"]);
    if (auth.errorResponse) return auth.errorResponse;

    await ensureStudioSchema();
    const { id } = await context.params;
    if (!UUID_REGEX.test(id)) {
      return NextResponse.json({ error: "Invalid asset ID" }, { status: 400 });
    }

    const existingRes = await query<Asset>(
      `SELECT * FROM assets WHERE id = $1`,
      [id]
    );
    const existingAsset = existingRes.rows[0];
    if (!existingAsset) {
      return NextResponse.json({ error: "Asset not found." }, { status: 404 });
    }
    if (!canEditAssetRecord(auth.user, existingAsset)) {
      return NextResponse.json(
        {
          error:
            "Forbidden. Contributors can only modify assets they uploaded.",
        },
        { status: 403 }
      );
    }

    const body = (await request.json()) as Record<string, unknown>;
    const updates: string[] = [];
    const values: unknown[] = [];

    const addField = (column: string, value: unknown) => {
      values.push(value);
      updates.push(`${column} = $${values.length}`);
    };

    if (typeof body.name === "string") {
      const trimmed = body.name.trim();
      if (!trimmed) {
        return NextResponse.json(
          { error: "Asset name cannot be empty." },
          { status: 400 }
        );
      }
      addField("name", trimmed);
    }

    if (typeof body.category === "string") {
      const cat = body.category.trim() as AssetCategory;
      if (!ASSET_CATEGORIES.includes(cat)) {
        return NextResponse.json(
          { error: `Invalid category "${cat}".` },
          { status: 400 }
        );
      }
      addField("category", cat);
    }

    if (typeof body.slot === "string") {
      const slot = body.slot.trim().toLowerCase();
      if (!slot) {
        return NextResponse.json(
          { error: "Slot cannot be empty." },
          { status: 400 }
        );
      }
      addField("slot", slot);
    }

    if (body.style !== undefined) {
      addField("style", typeof body.style === "string" ? body.style.trim() || null : null);
    }
    if (body.color_name !== undefined) {
      addField(
        "color_name",
        typeof body.color_name === "string" ? body.color_name.trim() || null : null
      );
    }
    if (body.color_hex !== undefined) {
      addField(
        "color_hex",
        typeof body.color_hex === "string" ? body.color_hex.trim() || null : null
      );
    }
    if (body.material !== undefined) {
      addField(
        "material",
        typeof body.material === "string" ? body.material.trim() || null : null
      );
    }
    if (body.vibe !== undefined) {
      addField("vibe", typeof body.vibe === "string" ? body.vibe.trim() || null : null);
    }

    const tags = parseTagsValue(body.tags);
    if (tags !== undefined) {
      addField("tags", tags);
    }

    if (body.metadata !== undefined && typeof body.metadata === "object" && body.metadata !== null) {
      addField("metadata", JSON.stringify(body.metadata));
    }

    if (typeof body.is_archived === "boolean") {
      addField("is_archived", body.is_archived);
    }

    if (updates.length === 0) {
      return NextResponse.json(
        { error: "No valid fields provided to update." },
        { status: 400 }
      );
    }

    values.push(id);
    const result = await query<Asset>(
      `UPDATE assets SET ${updates.join(", ")} WHERE id = $${values.length} RETURNING *`,
      values
    );

    if (result.rows.length === 0) {
      return NextResponse.json({ error: "Asset not found." }, { status: 404 });
    }

    const updatedAsset = result.rows[0];
    await syncAssetEmbedding(updatedAsset, { force: true }).catch((err) => {
      console.warn("Failed to re-index updated asset embedding:", err);
    });

    return NextResponse.json({ asset: updatedAsset });
  } catch (error) {
    console.error("PATCH /api/assets/[id] error:", error);
    const message =
      error instanceof Error ? error.message : "Failed to update asset";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await requireUserRole(["admin", "contributor"]);
    if (auth.errorResponse) return auth.errorResponse;

    await ensureStudioSchema();
    const { id } = await context.params;
    if (!UUID_REGEX.test(id)) {
      return NextResponse.json({ error: "Invalid asset ID" }, { status: 400 });
    }

    const { searchParams } = new URL(request.url);
    const permanent = searchParams.get("permanent") === "true";

    if (permanent && !canPermanentlyDeleteAsset(auth.user.role)) {
      return NextResponse.json(
        { error: "Forbidden. Only admins can permanently delete assets." },
        { status: 403 }
      );
    }

    const existingRes = await query<Asset>(
      `SELECT * FROM assets WHERE id = $1`,
      [id]
    );
    const existingAsset = existingRes.rows[0];
    if (!existingAsset) {
      return NextResponse.json({ error: "Asset not found." }, { status: 404 });
    }

    if (!permanent && !canEditAssetRecord(auth.user, existingAsset)) {
      return NextResponse.json(
        {
          error:
            "Forbidden. Contributors can only archive assets they uploaded.",
        },
        { status: 403 }
      );
    }

    if (!permanent) {
      const result = await query<Asset>(
        `UPDATE assets SET is_archived = TRUE WHERE id = $1 RETURNING *`,
        [id]
      );
      if (result.rows.length === 0) {
        return NextResponse.json({ error: "Asset not found." }, { status: 404 });
      }
      return NextResponse.json({
        archived: true,
        asset: result.rows[0],
      });
    }

    const deletedAsset = await withTransaction(async (client) => {
      // Remove junction references first because outfit_assets.asset_id is ON DELETE RESTRICT
      await client.query(`DELETE FROM outfit_assets WHERE asset_id = $1`, [id]);
      const res = await client.query<Asset>(
        `DELETE FROM assets WHERE id = $1 RETURNING *`,
        [id]
      );
      return res.rows[0] ?? null;
    });

    if (!deletedAsset) {
      return NextResponse.json({ error: "Asset not found." }, { status: 404 });
    }

    await deleteUploadedAssetFile(deletedAsset.file_key);

    return NextResponse.json({
      deleted: true,
      asset: deletedAsset,
    });
  } catch (error) {
    console.error("DELETE /api/assets/[id] error:", error);
    const message =
      error instanceof Error ? error.message : "Failed to delete asset";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
