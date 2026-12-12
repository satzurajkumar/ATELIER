import { NextResponse } from "next/server";
import { getUserById, requireUserRole } from "@/lib/auth";
import { query } from "@/lib/db";
import { USER_ROLES, type UserRole } from "@/lib/types";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await requireUserRole(["admin"]);
    if (auth.errorResponse) return auth.errorResponse;

    const { id } = await context.params;
    if (!UUID_REGEX.test(id)) {
      return NextResponse.json({ error: "Invalid user ID." }, { status: 400 });
    }

    const target = await getUserById(id);
    if (!target) {
      return NextResponse.json({ error: "User not found." }, { status: 404 });
    }

    const body = (await request.json()) as {
      role?: string;
      is_active?: boolean;
    };

    const nextRole =
      typeof body.role === "string"
        ? (body.role.trim().toLowerCase() as UserRole)
        : target.role;
    if (!USER_ROLES.includes(nextRole)) {
      return NextResponse.json(
        {
          error: `Invalid role "${nextRole}". Must be one of: ${USER_ROLES.join(", ")}.`,
        },
        { status: 400 }
      );
    }

    const nextActive =
      typeof body.is_active === "boolean" ? body.is_active : target.is_active;

    // Prevent removing the last active admin from the system
    const losingAdminAccess =
      target.role === "admin" &&
      target.is_active &&
      (nextRole !== "admin" || !nextActive);
    if (losingAdminAccess) {
      const otherAdmins = await query<{ count: number }>(
        `SELECT COUNT(*)::int AS count
         FROM users
         WHERE role = 'admin' AND is_active = TRUE AND id <> $1`,
        [id]
      );
      if ((otherAdmins.rows[0]?.count ?? 0) === 0) {
        return NextResponse.json(
          {
            error:
              "Cannot demote or deactivate the last active admin account.",
          },
          { status: 400 }
        );
      }
    }

    await query(
      `UPDATE users SET role = $1, is_active = $2 WHERE id = $3`,
      [nextRole, nextActive, id]
    );

    const updated = await getUserById(id);
    return NextResponse.json({ user: updated });
  } catch (error) {
    console.error("PATCH /api/users/[id] error:", error);
    const message =
      error instanceof Error ? error.message : "Failed to update user";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
