import { NextResponse } from "next/server";
import { processBatchAssetZip } from "@/lib/asset-batch";
import { requireUserRole } from "@/lib/auth";
import {
  MAX_BATCH_ZIP_BYTES,
  parseTargetImageFormatOverride,
  type StoredAssetMime,
} from "@/lib/types";

export async function POST(request: Request) {
  try {
    const auth = await requireUserRole(["admin"]);
    if (auth.errorResponse) return auth.errorResponse;

    const formData = await request.formData();
    const archive = formData.get("file") ?? formData.get("archive");

    if (!(archive instanceof File) || archive.size === 0) {
      return NextResponse.json(
        { error: "A .zip archive file is required." },
        { status: 400 }
      );
    }

    if (archive.size > MAX_BATCH_ZIP_BYTES) {
      return NextResponse.json(
        {
          error: `ZIP archive exceeds the ${Math.round(
            MAX_BATCH_ZIP_BYTES / (1024 * 1024)
          )} MB upload limit.`,
        },
        { status: 413 }
      );
    }

    const defaultCategory = String(
      formData.get("default_category") ?? ""
    ).trim();
    const defaultSlot = String(formData.get("default_slot") ?? "").trim();
    const importUnmatched = formData.get("import_unmatched") === "true";

    const rawTargetFormat =
      formData.get("target_format") ?? formData.get("output_format");
    let defaultTargetFormat: StoredAssetMime | undefined;
    try {
      defaultTargetFormat = parseTargetImageFormatOverride(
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

    const zipBuffer = Buffer.from(await archive.arrayBuffer());
    if (zipBuffer.length > MAX_BATCH_ZIP_BYTES) {
      return NextResponse.json(
        {
          error: `ZIP archive exceeds the ${Math.round(
            MAX_BATCH_ZIP_BYTES / (1024 * 1024)
          )} MB upload limit.`,
        },
        { status: 413 }
      );
    }
    const result = await processBatchAssetZip(zipBuffer, {
      defaultCategory: defaultCategory || undefined,
      defaultSlot: defaultSlot || undefined,
      importUnmatched,
      defaultTargetFormat,
      createdBy: auth.user.id,
    });

    if (result.importedCount === 0) {
      return NextResponse.json(
        {
          error:
            result.failedCount > 0 || result.skippedCount > 0
              ? "No assets were imported from the ZIP archive. Review item details below."
              : "No assets imported.",
          ...result,
        },
        { status: 422 }
      );
    }

    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    console.error("POST /api/assets/batch error:", error);
    const message =
      error instanceof Error ? error.message : "Batch ZIP import failed";
    const isPayloadTooLarge =
      message.includes("exceeds") || message.includes("too many files");
    const isClientError =
      isPayloadTooLarge ||
      message.includes("Invalid ZIP") ||
      message.includes("does not contain") ||
      message.includes("required");
    return NextResponse.json(
      { error: message },
      { status: isPayloadTooLarge ? 413 : isClientError ? 400 : 500 }
    );
  }
}
