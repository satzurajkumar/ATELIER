import { NextResponse } from "next/server";
import { requireUserRole } from "@/lib/auth";
import {
  getVectorIndexStatus,
  syncCatalogEmbeddings,
} from "@/lib/semantic-search";

export async function GET() {
  try {
    const auth = await requireUserRole(["admin"]);
    if (auth.errorResponse) return auth.errorResponse;

    const status = await getVectorIndexStatus();
    return NextResponse.json({ status });
  } catch (error) {
    console.error("GET /api/assets/semantic-index error:", error);
    const message =
      error instanceof Error
        ? error.message
        : "Failed to inspect semantic vector index";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const auth = await requireUserRole(["admin"]);
    if (auth.errorResponse) return auth.errorResponse;

    const body = (await request.json().catch(() => ({}))) as {
      force?: boolean;
    };
    const result = await syncCatalogEmbeddings({
      force: Boolean(body.force),
    });

    return NextResponse.json(result);
  } catch (error) {
    console.error("POST /api/assets/semantic-index error:", error);
    const message =
      error instanceof Error
        ? error.message
        : "Failed to synchronize semantic vector index";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
