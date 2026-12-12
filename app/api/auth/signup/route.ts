import { NextResponse } from "next/server";
import {
  createUserSessionCookie,
  ensureEnvAdminBootstrapped,
  getUserById,
  hashPassword,
  normalizeStringList,
} from "@/lib/auth";
import { withTransaction } from "@/lib/db";
import { ensureStudioSchema } from "@/lib/db-bootstrap";
import type { UserRole } from "@/lib/types";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const AVATAR_PALETTE = [
  "#1c1917",
  "#44403c",
  "#78350f",
  "#831843",
  "#312e81",
  "#064e3b",
];

export async function POST(request: Request) {
  try {
    await ensureStudioSchema();
    const body = (await request.json()) as Record<string, unknown>;

    const name = String(body.name ?? "").trim();
    const email = String(body.email ?? "").trim().toLowerCase();
    const password = typeof body.password === "string" ? body.password : "";
    const bio = String(body.bio ?? "").trim().slice(0, 300);

    if (!name || name.length < 2) {
      return NextResponse.json(
        { error: "Name must be at least 2 characters." },
        { status: 400 }
      );
    }

    if (!EMAIL_REGEX.test(email)) {
      return NextResponse.json(
        { error: "Please enter a valid email address." },
        { status: 400 }
      );
    }

    if (password.length < 6) {
      return NextResponse.json(
        { error: "Password must be at least 6 characters long." },
        { status: 400 }
      );
    }

    await ensureEnvAdminBootstrapped();

    const preferredStyles = normalizeStringList(body.preferred_styles);
    const preferredVibes = normalizeStringList(body.preferred_vibes);
    const preferredColors = normalizeStringList(body.preferred_colors);
    const preferredMaterials = normalizeStringList(body.preferred_materials);
    const preferredCategories = normalizeStringList(body.preferred_categories).map(
      (c) => c.toLowerCase()
    );

    const passwordHash = hashPassword(password);
    const avatarColor =
      typeof body.avatar_color === "string" &&
      /^#[0-9a-fA-F]{6}$/.test(body.avatar_color.trim())
        ? body.avatar_color.trim()
        : AVATAR_PALETTE[email.length % AVATAR_PALETTE.length];

    let insertedId: string;
    let claimedAdminSetup = false;
    try {
      const created = await withTransaction(async (client) => {
        // Serialize initial admin bootstrap check across concurrent signup requests
        await client.query(`SELECT pg_advisory_xact_lock(948201)`);
        const adminCheck = await client.query<{ exists: boolean }>(
          `SELECT EXISTS(SELECT 1 FROM users WHERE role = 'admin' AND is_active = TRUE) AS exists`
        );
        const adminExists = Boolean(adminCheck.rows[0]?.exists);
        // Only the very first account created (when zero admins exist) becomes Main Admin.
        const assignedRole: UserRole = adminExists ? "user" : "admin";

        const insertRes = await client.query<{ id: string }>(
          `INSERT INTO users (
            name, email, password_hash, role, bio,
            preferred_styles, preferred_vibes, preferred_colors,
            preferred_materials, preferred_categories,
            avatar_color, last_login_at
          ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, NOW())
          RETURNING id`,
          [
            name,
            email,
            passwordHash,
            assignedRole,
            bio,
            preferredStyles,
            preferredVibes,
            preferredColors,
            preferredMaterials,
            preferredCategories,
            avatarColor,
          ]
        );

        return {
          id: insertRes.rows[0].id,
          claimedAdminSetup: !adminExists,
        };
      });

      insertedId = created.id;
      claimedAdminSetup = created.claimedAdminSetup;
    } catch (dbErr) {
      const code = (dbErr as { code?: string }).code;
      if (code === "23505") {
        return NextResponse.json(
          { error: "An account with this email already exists." },
          { status: 409 }
        );
      }
      throw dbErr;
    }

    await createUserSessionCookie(insertedId);
    const user = await getUserById(insertedId);

    return NextResponse.json(
      {
        user,
        claimedAdminSetup,
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("POST /api/auth/signup error:", error);
    const message =
      error instanceof Error ? error.message : "Failed to create account";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
