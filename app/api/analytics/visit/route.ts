import crypto from "node:crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { query } from "@/lib/db";
import { ensureStudioSchema } from "@/lib/db-bootstrap";

const VISITOR_COOKIE_NAME = "atelier_vid";
const VISITOR_COOKIE_TTL_SECONDS = 60 * 60 * 24 * 365; // 1 year

export async function POST(request: Request) {
  try {
    await ensureStudioSchema();

    const body = (await request.json().catch(() => ({}))) as {
      path?: string;
      referrer?: string;
    };

    const rawPath = String(body.path ?? "/").trim();
    const visitPath = rawPath.startsWith("/") ? rawPath.slice(0, 120) : "/";
    if (visitPath.startsWith("/analytics") || visitPath.startsWith("/api")) {
      return NextResponse.json({ tracked: false, reason: "excluded" });
    }

    const cookieStore = await cookies();
    let visitorKey = cookieStore.get(VISITOR_COOKIE_NAME)?.value?.trim();
    let issuedCookie = false;
    if (!visitorKey || visitorKey.length > 64) {
      visitorKey = crypto.randomBytes(16).toString("hex");
      issuedCookie = true;
    }

    const user = await getCurrentUser();
    const userId = user?.id ?? null;

    // Deduplicate identical rapid reloads (e.g., StrictMode double mount within 60s)
    const recentDup = await query<{ exists: boolean }>(
      `SELECT EXISTS(
         SELECT 1
         FROM site_visit_events
         WHERE visitor_key = $1
           AND path = $2
           AND (user_id IS NOT DISTINCT FROM $3)
           AND created_at > NOW() - INTERVAL '60 seconds'
       ) AS exists`,
      [visitorKey, visitPath, userId]
    );

    if (!recentDup.rows[0]?.exists) {
      const referrer =
        typeof body.referrer === "string" && body.referrer.trim()
          ? body.referrer.trim().slice(0, 240)
          : null;

      await query(
        `INSERT INTO site_visit_events (visitor_key, user_id, path, referrer)
         VALUES ($1, $2, $3, $4)`,
        [visitorKey, userId, visitPath, referrer]
      );
    }

    if (issuedCookie) {
      cookieStore.set(VISITOR_COOKIE_NAME, visitorKey, {
        httpOnly: true,
        sameSite: "lax",
        path: "/",
        maxAge: VISITOR_COOKIE_TTL_SECONDS,
      });
    }

    return NextResponse.json({ tracked: true }, { status: 201 });
  } catch (error) {
    console.error("POST /api/analytics/visit error:", error);
    return NextResponse.json(
      { error: "Failed to record visit" },
      { status: 500 }
    );
  }
}
