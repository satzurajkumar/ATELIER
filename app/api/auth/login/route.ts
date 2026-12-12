import { NextResponse } from "next/server";
import {
  createUserSessionCookie,
  findUserWithPasswordByEmail,
  getUserById,
  verifyPassword,
} from "@/lib/auth";
import { query } from "@/lib/db";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      email?: string;
      password?: string;
    };

    const email = String(body.email ?? "").trim().toLowerCase();
    const password = typeof body.password === "string" ? body.password : "";

    if (!email || !password) {
      return NextResponse.json(
        { error: "Email and password are required." },
        { status: 400 }
      );
    }

    const record = await findUserWithPasswordByEmail(email);
    if (!record || !verifyPassword(password, record.password_hash)) {
      return NextResponse.json(
        { error: "Invalid email or password." },
        { status: 401 }
      );
    }

    if (!record.is_active) {
      return NextResponse.json(
        { error: "Your account has been deactivated by an administrator." },
        { status: 403 }
      );
    }

    await query(`UPDATE users SET last_login_at = NOW() WHERE id = $1`, [
      record.id,
    ]);
    await createUserSessionCookie(record.id);
    const user = await getUserById(record.id);

    return NextResponse.json({ user });
  } catch (error) {
    console.error("POST /api/auth/login error:", error);
    const message =
      error instanceof Error ? error.message : "Failed to sign in";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
