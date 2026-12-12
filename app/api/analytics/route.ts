import { NextResponse } from "next/server";
import { getStudioAnalyticsReport } from "@/lib/analytics";
import { requireUserRole } from "@/lib/auth";

export async function GET(request: Request) {
  try {
    const auth = await requireUserRole(["admin"]);
    if (auth.errorResponse) return auth.errorResponse;

    const { searchParams } = new URL(request.url);
    const rawRange = searchParams.get("range") ?? "30";
    const parsedDays =
      rawRange === "7" || rawRange === "7d"
        ? 7
        : rawRange === "90" || rawRange === "90d"
          ? 90
          : 30;

    const analytics = await getStudioAnalyticsReport(parsedDays);
    return NextResponse.json(analytics);
  } catch (error) {
    console.error("GET /api/analytics error:", error);
    const message =
      error instanceof Error ? error.message : "Failed to load analytics";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
