import { NextResponse } from "next/server";
import { clearUserSessionCookie } from "@/lib/auth";

export async function POST() {
  try {
    await clearUserSessionCookie();
    return NextResponse.json({ loggedOut: true });
  } catch (error) {
    console.error("POST /api/auth/logout error:", error);
    return NextResponse.json(
      { error: "Failed to log out" },
      { status: 500 }
    );
  }
}
