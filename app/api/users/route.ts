import { NextResponse } from "next/server";
import { requireUserRole } from "@/lib/auth";
import { query } from "@/lib/db";
import { ensureStudioSchema } from "@/lib/db-bootstrap";
import type { UserProfile } from "@/lib/types";

interface AdminUserRow extends UserProfile {
  outfits_count: number;
  generations_count: number;
  selections_count: number;
  assets_contributed_count: number;
}

export async function GET() {
  try {
    const auth = await requireUserRole(["admin"]);
    if (auth.errorResponse) return auth.errorResponse;

    await ensureStudioSchema();

    const res = await query<AdminUserRow>(`
      SELECT
        u.id, u.name, u.email, u.role, u.bio,
        u.preferred_styles, u.preferred_vibes, u.preferred_colors,
        u.preferred_materials, u.preferred_categories,
        u.avatar_color, u.is_active, u.last_login_at, u.created_at, u.updated_at,
        COALESCE((SELECT COUNT(*)::int FROM outfits o WHERE o.user_id = u.id AND o.is_archived = FALSE), 0) AS outfits_count,
        COALESCE((SELECT COUNT(*)::int FROM generations g WHERE g.user_id = u.id), 0) AS generations_count,
        COALESCE((SELECT COUNT(*)::int FROM asset_usage_events e WHERE e.user_id = u.id), 0) AS selections_count,
        COALESCE((SELECT COUNT(*)::int FROM assets a WHERE a.created_by = u.id AND a.is_archived = FALSE), 0) AS assets_contributed_count
      FROM users u
      ORDER BY
        CASE u.role
          WHEN 'admin' THEN 1
          WHEN 'contributor' THEN 2
          ELSE 3
        END,
        u.created_at ASC
    `);

    return NextResponse.json({ users: res.rows });
  } catch (error) {
    console.error("GET /api/users error:", error);
    const message =
      error instanceof Error ? error.message : "Failed to load users";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
