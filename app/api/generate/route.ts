import { NextResponse } from "next/server";
import { getAIProvider, type GenerationSettings } from "@/lib/ai-providers";
import { getCurrentUser, requireAuthenticatedUser } from "@/lib/auth";
import { query } from "@/lib/db";
import { ensureStudioSchema } from "@/lib/db-bootstrap";
import { saveGeneratedImageFile } from "@/lib/storage";
import { isValidUuid, type Generation } from "@/lib/types";

export async function GET() {
  try {
    await ensureStudioSchema();
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ generations: [] });
    }

    const result = await query<Generation>(
      `SELECT * FROM generations
       WHERE user_id = $1 OR ($2 = 'admin' AND user_id IS NULL)
       ORDER BY created_at DESC
       LIMIT 24`,
      [user.id, user.role]
    );
    return NextResponse.json({ generations: result.rows });
  } catch (error) {
    console.error("GET /api/generate error:", error);
    const message =
      error instanceof Error ? error.message : "Failed to fetch generations";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  let generationId: string | null = null;

  try {
    const auth = await requireAuthenticatedUser();
    if (auth.errorResponse) return auth.errorResponse;

    await ensureStudioSchema();
    const body = (await request.json()) as {
      provider?: string;
      model?: string;
      outfitId?: string | null;
      prompt?: string;
      referenceFiles?: string[];
      referenceAssetIds?: string[];
      settings?: GenerationSettings;
    };

    const providerId = body.provider?.trim() || "gemini";
    const prompt = body.prompt?.trim();
    const outfitId = body.outfitId?.trim() || null;
    const referenceFiles = Array.isArray(body.referenceFiles)
      ? body.referenceFiles
      : [];
    const referenceAssetIds = Array.isArray(body.referenceAssetIds)
      ? body.referenceAssetIds.map((id) => String(id).trim()).filter(Boolean)
      : [];
    const settings = body.settings ?? {};

    if (!prompt) {
      return NextResponse.json(
        { error: "Prompt is required to generate an image." },
        { status: 400 }
      );
    }

    if (outfitId) {
      if (!isValidUuid(outfitId)) {
        return NextResponse.json(
          { error: "Invalid outfitId format." },
          { status: 400 }
        );
      }
      const outfitCheck = await query<{
        user_id: string | null;
        is_archived: boolean;
      }>(`SELECT user_id, is_archived FROM outfits WHERE id = $1`, [outfitId]);
      const outfitRow = outfitCheck.rows[0];
      if (!outfitRow || outfitRow.is_archived) {
        return NextResponse.json(
          { error: "Referenced outfit was not found or is archived." },
          { status: 404 }
        );
      }
      const canUseOutfit =
        outfitRow.user_id === auth.user.id ||
        (auth.user.role === "admin" && outfitRow.user_id === null);
      if (!canUseOutfit) {
        return NextResponse.json(
          { error: "Forbidden. You do not own the referenced outfit." },
          { status: 403 }
        );
      }
    }

    for (const refId of referenceAssetIds) {
      if (!isValidUuid(refId)) {
        return NextResponse.json(
          { error: "Invalid asset UUID in referenceAssetIds." },
          { status: 400 }
        );
      }
    }

    if (referenceAssetIds.length > 0) {
      const uniqueRefIds = Array.from(new Set(referenceAssetIds));
      const refCheck = await query<{ id: string }>(
        `SELECT id FROM assets WHERE id = ANY($1::uuid[]) AND is_archived = FALSE`,
        [uniqueRefIds]
      );
      if (refCheck.rows.length !== uniqueRefIds.length) {
        return NextResponse.json(
          { error: "One or more reference assets were not found or are archived." },
          { status: 400 }
        );
      }
    }

    for (const refPath of referenceFiles) {
      if (
        typeof refPath !== "string" ||
        (!refPath.startsWith("/uploads/") && !refPath.startsWith("/generations/"))
      ) {
        return NextResponse.json(
          { error: "Reference files must point to /uploads/ or /generations/ assets." },
          { status: 400 }
        );
      }
    }

    const adapter = getAIProvider(providerId);
    const modelName = body.model?.trim() || adapter.defaultModel;

    const pendingResult = await query<Generation>(
      `INSERT INTO generations (
        user_id, outfit_id, provider, model, prompt, reference_asset_ids, status, settings
      ) VALUES ($1, $2, $3, $4, $5, $6, 'pending', $7)
      RETURNING *`,
      [
        auth.user.id,
        outfitId,
        adapter.id,
        modelName,
        prompt,
        referenceAssetIds,
        JSON.stringify(settings),
      ]
    );
    generationId = pendingResult.rows[0]?.id ?? null;

    const output = await adapter.generate({
      prompt,
      model: modelName,
      referenceFiles,
      settings,
    });

    const saved = await saveGeneratedImageFile(output.imageBuffer, adapter.id);

    const completedResult = await query<Generation>(
      `UPDATE generations
       SET status = 'completed',
           model = $2,
           image_url = $3,
           file_key = $4,
           settings = $5
       WHERE id = $1
       RETURNING *`,
      [
        generationId,
        output.modelUsed,
        saved.imageUrl,
        saved.fileKey,
        JSON.stringify({
          ...settings,
          ...(output.providerMetadata ?? {}),
        }),
      ]
    );

    return NextResponse.json(
      { generation: completedResult.rows[0] },
      { status: 201 }
    );
  } catch (error) {
    console.error("POST /api/generate error:", error);
    const message =
      error instanceof Error ? error.message : "Image generation failed";

    let failedGeneration: Generation | null = null;
    if (generationId) {
      try {
        const failRes = await query<Generation>(
          `UPDATE generations
           SET status = 'failed', error_message = $2
           WHERE id = $1
           RETURNING *`,
          [generationId, message]
        );
        failedGeneration = failRes.rows[0] ?? null;
      } catch {
        // ignore secondary failure
      }
    }

    const status =
      message.includes("Unsupported AI provider") ||
      message.includes("Prompt is required") ||
      message.includes("is not set")
        ? 400
        : 500;

    return NextResponse.json(
      { error: message, generation: failedGeneration },
      { status }
    );
  }
}
