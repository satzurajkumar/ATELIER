"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Loader2,
  ShieldCheck,
  Sparkles,
  UserPlus,
  LogIn,
} from "lucide-react";
import { useAuth } from "./AuthProvider";
import { InterestTagPicker } from "./InterestTagPicker";
import type { UserInterestPreferences } from "@/lib/types";

const INITIAL_PREFERENCES: UserInterestPreferences = {
  preferred_styles: [],
  preferred_vibes: [],
  preferred_colors: [],
  preferred_materials: [],
  preferred_categories: [],
};

export function AuthForm({ mode }: { mode: "login" | "signup" }) {
  const router = useRouter();
  const { needsAdminSetup, refreshAuth, setUser } = useAuth();

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [bio, setBio] = useState("");
  const [preferences, setPreferences] =
    useState<UserInterestPreferences>(INITIAL_PREFERENCES);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      const endpoint =
        mode === "login" ? "/api/auth/login" : "/api/auth/signup";
      const payload =
        mode === "login"
          ? { email, password }
          : {
              name,
              email,
              password,
              bio,
              ...preferences,
            };

      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Authentication failed");
      }

      setUser(data.user ?? null);
      await refreshAuth();
      router.push("/");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Authentication request failed"
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-xl px-4 py-10 sm:px-6">
      <div className="rounded-2xl border border-stone-200 bg-white p-6 shadow-2xs space-y-5">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            {mode === "login" ? (
              <LogIn className="h-5 w-5 text-stone-800" />
            ) : needsAdminSetup ? (
              <ShieldCheck className="h-5 w-5 text-amber-700" />
            ) : (
              <UserPlus className="h-5 w-5 text-stone-800" />
            )}
            <h1 className="text-lg font-semibold tracking-tight text-stone-900">
              {mode === "login"
                ? "Sign In to ATELIER"
                : needsAdminSetup
                  ? "Claim Main Admin Account"
                  : "Create ATELIER Account"}
            </h1>
          </div>
          <p className="text-xs text-stone-500">
            {mode === "login"
              ? "Access your personalized outfit recommendations, saved looks, and studio permissions."
              : needsAdminSetup
                ? "First-time setup: your account will be assigned the Main Admin role with full asset and user-role controls."
                : "New accounts start with the standard User role (an Admin can promote accounts to Contributor)."}
          </p>
        </div>

        {mode === "login" && needsAdminSetup && (
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-950 flex flex-wrap items-center justify-between gap-2">
            <span>
              No studio users configured yet. Create your Main Admin login
              first.
            </span>
            <Link
              href="/signup"
              className="rounded-lg bg-amber-900 px-3 py-1 font-medium text-white hover:bg-amber-800"
            >
              Claim Admin →
            </Link>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {mode === "signup" && (
            <div>
              <label className="block text-[11px] font-medium text-stone-700 mb-1">
                Full Name *
              </label>
              <input
                type="text"
                required
                minLength={2}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Your name or studio handle"
                className="w-full rounded-lg border border-stone-200 bg-stone-50 px-3 py-2 text-xs text-stone-900 focus:border-stone-400 focus:bg-white focus:outline-none"
              />
            </div>
          )}

          <div>
            <label className="block text-[11px] font-medium text-stone-700 mb-1">
              Email Address *
            </label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@studio.local"
              className="w-full rounded-lg border border-stone-200 bg-stone-50 px-3 py-2 text-xs text-stone-900 focus:border-stone-400 focus:bg-white focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-[11px] font-medium text-stone-700 mb-1">
              Password *
            </label>
            <input
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={
                mode === "signup" ? "At least 6 characters" : "Enter password"
              }
              className="w-full rounded-lg border border-stone-200 bg-stone-50 px-3 py-2 text-xs text-stone-900 focus:border-stone-400 focus:bg-white focus:outline-none"
            />
          </div>

          {mode === "signup" && (
            <>
              <div>
                <label className="block text-[11px] font-medium text-stone-700 mb-1">
                  Styling Focus / Bio (optional)
                </label>
                <input
                  type="text"
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  placeholder="e.g., Editorial womenswear lookbooks & minimal footwear"
                  className="w-full rounded-lg border border-stone-200 bg-stone-50 px-3 py-2 text-xs text-stone-900 focus:border-stone-400 focus:bg-white focus:outline-none"
                />
              </div>

              <div className="rounded-xl border border-stone-200 bg-stone-50/70 p-4 space-y-3">
                <div className="flex items-center gap-1.5">
                  <Sparkles className="h-3.5 w-3.5 text-amber-700" />
                  <span className="text-xs font-semibold text-stone-900">
                    Style Interests Profile (Powers Personalized Recommendations)
                  </span>
                </div>
                <InterestTagPicker
                  preferences={preferences}
                  onChange={setPreferences}
                />
              </div>
            </>
          )}

          {error && (
            <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-stone-900 px-4 py-2.5 text-xs font-medium text-white hover:bg-stone-800 disabled:opacity-50"
          >
            {submitting ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                {mode === "login" ? "Signing in..." : "Creating account..."}
              </>
            ) : mode === "login" ? (
              "Sign In"
            ) : needsAdminSetup ? (
              "Create Main Admin Account"
            ) : (
              "Sign Up"
            )}
          </button>
        </form>

        <div className="border-t border-stone-100 pt-4 text-center text-xs text-stone-500">
          {mode === "login" ? (
            <>
              New to ATELIER?{" "}
              <Link
                href="/signup"
                className="font-semibold text-stone-900 hover:underline"
              >
                Sign up for a profile
              </Link>
            </>
          ) : (
            <>
              Already have an account?{" "}
              <Link
                href="/login"
                className="font-semibold text-stone-900 hover:underline"
              >
                Sign in
              </Link>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
