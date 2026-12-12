import crypto from "node:crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { query } from "./db";
import { ensureStudioSchema } from "./db-bootstrap";
import type { UserProfile, UserRole } from "./types";

export const SESSION_COOKIE_NAME = "atelier_session";
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 30; // 30 days

const USER_PUBLIC_COLUMNS = `
  id, name, email, role, bio,
  preferred_styles, preferred_vibes, preferred_colors,
  preferred_materials, preferred_categories,
  avatar_color, is_active, last_login_at, created_at, updated_at
`;

interface UserRowWithPassword extends UserProfile {
  password_hash: string;
}

let envAdminSeedPromise: Promise<void> | null = null;

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(":");
  if (parts.length !== 2) return false;
  const [salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;

  const expectedBuf = Buffer.from(expectedHex, "hex");
  const actualBuf = crypto.scryptSync(password, salt, 64);
  if (expectedBuf.length !== actualBuf.length) return false;

  return crypto.timingSafeEqual(expectedBuf, actualBuf);
}

/**
 * Optionally seeds a Main Admin user if ADMIN_EMAIL & ADMIN_PASSWORD are provided
 * in .env.local. Safe & idempotent across concurrent startup calls.
 */
export async function ensureEnvAdminBootstrapped(): Promise<void> {
  if (!envAdminSeedPromise) {
    envAdminSeedPromise = (async () => {
      const adminEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase();
      const adminPassword = process.env.ADMIN_PASSWORD?.trim();
      const adminName = process.env.ADMIN_NAME?.trim() || "Atelier Admin";

      if (!adminEmail || !adminPassword) return;

      const passwordHash = hashPassword(adminPassword);
      await query(
        `INSERT INTO users (name, email, password_hash, role, avatar_color)
         VALUES ($1, $2, $3, 'admin', '#1c1917')
         ON CONFLICT (email) DO NOTHING`,
        [adminName, adminEmail, passwordHash]
      );
    })().catch((err) => {
      envAdminSeedPromise = null;
      throw err;
    });
  }
  return envAdminSeedPromise;
}

export async function hasAnyAdminUser(): Promise<boolean> {
  await ensureStudioSchema();
  await ensureEnvAdminBootstrapped();
  const res = await query<{ exists: boolean }>(
    `SELECT EXISTS(SELECT 1 FROM users WHERE role = 'admin' AND is_active = TRUE) AS exists`
  );
  return Boolean(res.rows[0]?.exists);
}

export async function getUserById(userId: string): Promise<UserProfile | null> {
  await ensureStudioSchema();
  const res = await query<UserProfile>(
    `SELECT ${USER_PUBLIC_COLUMNS} FROM users WHERE id = $1`,
    [userId]
  );
  return res.rows[0] ?? null;
}

export async function findUserWithPasswordByEmail(
  email: string
): Promise<UserRowWithPassword | null> {
  await ensureStudioSchema();
  await ensureEnvAdminBootstrapped();
  const res = await query<UserRowWithPassword>(
    `SELECT ${USER_PUBLIC_COLUMNS}, password_hash FROM users WHERE LOWER(email) = LOWER($1)`,
    [email.trim()]
  );
  return res.rows[0] ?? null;
}

/**
 * Resolves the currently signed-in user from the HTTP-only session cookie,
 * returning null when unauthenticated, expired, or deactivated.
 */
export async function getCurrentUser(): Promise<UserProfile | null> {
  try {
    await ensureStudioSchema();
    await ensureEnvAdminBootstrapped();

    const cookieStore = await cookies();
    const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
    if (!token) return null;

    const res = await query<UserProfile>(
      `SELECT u.id, u.name, u.email, u.role, u.bio,
              u.preferred_styles, u.preferred_vibes, u.preferred_colors,
              u.preferred_materials, u.preferred_categories,
              u.avatar_color, u.is_active, u.last_login_at, u.created_at, u.updated_at
       FROM user_sessions s
       INNER JOIN users u ON u.id = s.user_id
       WHERE s.token = $1
         AND s.expires_at > NOW()
         AND u.is_active = TRUE
       LIMIT 1`,
      [token]
    );

    return res.rows[0] ?? null;
  } catch {
    return null;
  }
}

export async function createUserSessionCookie(userId: string): Promise<void> {
  await ensureStudioSchema();
  const token = crypto.randomBytes(32).toString("hex");
  const expiresAt = new Date(Date.now() + SESSION_TTL_SECONDS * 1000);

  await query(
    `INSERT INTO user_sessions (token, user_id, expires_at)
     VALUES ($1, $2, $3)`,
    [token, userId, expiresAt]
  );

  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
  });
}

export async function clearUserSessionCookie(): Promise<void> {
  try {
    await ensureStudioSchema();
    const cookieStore = await cookies();
    const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
    if (token) {
      await query(`DELETE FROM user_sessions WHERE token = $1`, [token]);
    }
    cookieStore.delete(SESSION_COOKIE_NAME);
  } catch {
    // ignore cleanup failures
  }
}

export async function requireAuthenticatedUser(): Promise<
  | { user: UserProfile; errorResponse?: never }
  | { user?: never; errorResponse: NextResponse }
> {
  const user = await getCurrentUser();
  if (!user) {
    return {
      errorResponse: NextResponse.json(
        { error: "Authentication required. Please sign in to continue." },
        { status: 401 }
      ),
    };
  }
  return { user };
}

export async function requireUserRole(
  allowedRoles: UserRole[]
): Promise<
  | { user: UserProfile; errorResponse?: never }
  | { user?: never; errorResponse: NextResponse }
> {
  const auth = await requireAuthenticatedUser();
  if (auth.errorResponse) return auth;

  if (!allowedRoles.includes(auth.user.role)) {
    return {
      errorResponse: NextResponse.json(
        {
          error: `Forbidden. Requires ${allowedRoles.join(" or ")} role (your role: ${auth.user.role}).`,
        },
        { status: 403 }
      ),
    };
  }

  return { user: auth.user };
}

export function normalizeStringList(raw: unknown): string[] {
  if (!raw) return [];
  const items = Array.isArray(raw)
    ? raw.map((v) => String(v))
    : typeof raw === "string"
      ? raw.split(",")
      : [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of items) {
    const clean = item.trim();
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(clean);
  }
  return out.slice(0, 20);
}
