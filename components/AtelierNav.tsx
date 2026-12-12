"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BarChart3,
  FolderKanban,
  Layers,
  LogIn,
  LogOut,
  ShieldCheck,
  Sparkles,
  User as UserIcon,
  UserPlus,
} from "lucide-react";
import { useAuth } from "./AuthProvider";
import { canAccessAssetManager, canViewAnalytics } from "@/lib/types";

export function AtelierNav() {
  const pathname = usePathname();
  const { user, needsAdminSetup, loadingAuth, logout } = useAuth();

  const isAdmin = pathname.startsWith("/admin");
  const isAnalytics = pathname.startsWith("/analytics");
  const isProfile = pathname.startsWith("/profile");
  const isAuth = pathname.startsWith("/login") || pathname.startsWith("/signup");
  const showManagerLink = canAccessAssetManager(user?.role);
  const showAnalyticsLink = canViewAnalytics(user?.role);

  return (
    <header className="sticky top-0 z-40 border-b border-stone-200/90 bg-[#fbfaf8]/90 backdrop-blur-md">
      <div className="mx-auto flex h-14 max-w-[1600px] items-center justify-between gap-3 px-4 sm:px-6">
        <div className="flex items-center gap-4 sm:gap-6">
          <Link href="/" className="flex items-center gap-2.5 group">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-stone-900 text-stone-50 transition-transform group-hover:scale-105">
              <Sparkles className="h-4 w-4" />
            </span>
            <div className="flex flex-col">
              <span className="text-sm font-semibold tracking-[0.22em] text-stone-900">
                ATELIER
              </span>
              <span className="text-[10px] uppercase tracking-widest text-stone-500 -mt-0.5 hidden sm:block">
                Local Studio
              </span>
            </div>
          </Link>

          <nav className="flex items-center gap-1 rounded-lg bg-stone-100 p-1">
            <Link
              href="/"
              className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                !isAdmin && !isAnalytics && !isProfile && !isAuth
                  ? "bg-white text-stone-900 shadow-xs"
                  : "text-stone-600 hover:text-stone-900"
              }`}
            >
              <Layers className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Outfit Builder</span>
              <span className="sm:hidden">Builder</span>
            </Link>

            {showManagerLink && (
              <Link
                href="/admin"
                className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                  isAdmin
                    ? "bg-white text-stone-900 shadow-xs"
                    : "text-stone-600 hover:text-stone-900"
                }`}
              >
                <FolderKanban className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">
                  {user?.role === "admin"
                    ? "Admin Manager"
                    : "Contributor Studio"}
                </span>
                <span className="sm:hidden">Manage</span>
              </Link>
            )}

            {showAnalyticsLink && (
              <Link
                href="/analytics"
                className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                  isAnalytics
                    ? "bg-white text-stone-900 shadow-xs"
                    : "text-stone-600 hover:text-stone-900"
                }`}
              >
                <BarChart3 className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Analytics</span>
                <span className="sm:hidden">Stats</span>
              </Link>
            )}

            {user && (
              <Link
                href="/profile"
                className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                  isProfile
                    ? "bg-white text-stone-900 shadow-xs"
                    : "text-stone-600 hover:text-stone-900"
                }`}
              >
                <UserIcon className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">My Profile</span>
                <span className="sm:hidden">Profile</span>
              </Link>
            )}
          </nav>
        </div>

        <div className="flex items-center gap-2">
          {loadingAuth ? (
            <div className="h-8 w-28 rounded-lg bg-stone-100 animate-pulse" />
          ) : user ? (
            <>
              <Link
                href="/profile"
                className="flex items-center gap-2 rounded-full border border-stone-200 bg-white py-1 pl-1.5 pr-3 text-xs hover:border-stone-300 transition-colors"
              >
                <span
                  className="flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-semibold text-white"
                  style={{ backgroundColor: user.avatar_color || "#1c1917" }}
                >
                  {user.name.slice(0, 1).toUpperCase()}
                </span>
                <span className="max-w-[110px] truncate font-medium text-stone-900 hidden sm:inline">
                  {user.name}
                </span>
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wider ${
                    user.role === "admin"
                      ? "bg-amber-100 text-amber-900"
                      : user.role === "contributor"
                        ? "bg-sky-100 text-sky-900"
                        : "bg-stone-100 text-stone-700"
                  }`}
                >
                  {user.role}
                </span>
              </Link>

              <button
                type="button"
                onClick={() => void logout()}
                className="inline-flex items-center gap-1 rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-xs font-medium text-stone-600 hover:bg-stone-100 hover:text-stone-900"
                title="Sign out"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span className="hidden md:inline">Sign Out</span>
              </button>
            </>
          ) : (
            <div className="flex items-center gap-1.5">
              <Link
                href="/login"
                className="inline-flex items-center gap-1 rounded-lg border border-stone-200 bg-white px-3 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-100"
              >
                <LogIn className="h-3.5 w-3.5" />
                Sign In
              </Link>
              <Link
                href="/signup"
                className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-medium text-white ${
                  needsAdminSetup
                    ? "bg-amber-900 hover:bg-amber-800"
                    : "bg-stone-900 hover:bg-stone-800"
                }`}
              >
                {needsAdminSetup ? (
                  <>
                    <ShieldCheck className="h-3.5 w-3.5" />
                    Claim Admin
                  </>
                ) : (
                  <>
                    <UserPlus className="h-3.5 w-3.5" />
                    Sign Up
                  </>
                )}
              </Link>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
