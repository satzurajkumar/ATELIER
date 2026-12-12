import { NextResponse } from "next/server";
import { getCurrentUser, hasAnyAdminUser } from "@/lib/auth";

export async function GET() {
  try {
    const [user, adminExists] = await Promise.all([
      getCurrentUser(),
      hasAnyAdminUser(),
    ]);

    return NextResponse.json({
      user,
      needsAdminSetup: !adminExists,
    });
  } catch (error) {
    console.error("GET /api/auth/me error:", error);
    const message =
      error instanceof Error ? error.message : "Failed to inspect session";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
