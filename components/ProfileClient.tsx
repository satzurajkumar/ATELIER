/* eslint-disable @next/next/no-img-element */
"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  FolderOpen,
  Layers,
  Loader2,
  Save,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  User as UserIcon,
  Wand2,
} from "lucide-react";
import { useAuth } from "./AuthProvider";
import { InterestTagPicker } from "./InterestTagPicker";
import type {
  Generation,
  LearnedInterestProfile,
  Outfit,
  UserInterestPreferences,
  UserRole,
} from "@/lib/types";

interface ProfilePayload {
  activityStats: {
    outfitsCount: number;
    generationsCount: number;
    selectionsCount: number;
    assetsContributedCount: number;
    uniqueAssetsUsedCount: number;
  };
  learnedInterests: LearnedInterestProfile | null;
  recentOutfits: Outfit[];
  recentGenerations: Generation[];
}

const AVATAR_SWATCHES = [
  "#1c1917",
  "#44403c",
  "#78350f",
  "#831843",
  "#312e81",
  "#064e3b",
];

function roleBadgeStyle(role: UserRole): string {
  switch (role) {
    case "admin":
      return "bg-amber-100 text-amber-950 border-amber-300";
    case "contributor":
      return "bg-sky-100 text-sky-900 border-sky-200";
    case "user":
    default:
      return "bg-stone-100 text-stone-800 border-stone-200";
  }
}

export function ProfileClient() {
  const { user, loadingAuth, refreshAuth, setUser } = useAuth();

  const [profileData, setProfileData] = useState<ProfilePayload | null>(null);
  const [loadingProfile, setLoadingProfile] = useState(true);
  const [name, setName] = useState("");
  const [bio, setBio] = useState("");
  const [avatarColor, setAvatarColor] = useState("#1c1917");
  const [preferences, setPreferences] = useState<UserInterestPreferences>({
    preferred_styles: [],
    preferred_vibes: [],
    preferred_colors: [],
    preferred_materials: [],
    preferred_categories: [],
  });

  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);

  useEffect(() => {
    if (loadingAuth || !user) return;
    let cancelled = false;
    fetch("/api/profile", { cache: "no-store" })
      .then(async (res) => {
        if (!res.ok || cancelled) return;
        const data = await res.json();
        if (cancelled) return;
        setProfileData({
          activityStats: data.activityStats,
          learnedInterests: data.learnedInterests ?? null,
          recentOutfits: data.recentOutfits ?? [],
          recentGenerations: data.recentGenerations ?? [],
        });
        if (data.user) {
          setName(data.user.name ?? "");
          setBio(data.user.bio ?? "");
          setAvatarColor(data.user.avatar_color ?? "#1c1917");
          setPreferences({
            preferred_styles: data.user.preferred_styles ?? [],
            preferred_vibes: data.user.preferred_vibes ?? [],
            preferred_colors: data.user.preferred_colors ?? [],
            preferred_materials: data.user.preferred_materials ?? [],
            preferred_categories: data.user.preferred_categories ?? [],
          });
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingProfile(false);
      });
    return () => {
      cancelled = true;
    };
  }, [loadingAuth, user]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSaveError(null);
    setSaveMessage(null);

    try {
      const res = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          bio,
          avatar_color: avatarColor,
          ...preferences,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to save profile");
      }
      setUser(data.user);
      await refreshAuth();
      setSaveMessage(
        "Profile & taste interests saved — your Outfit Builder recommendations are now updated."
      );
    } catch (err) {
      setSaveError(
        err instanceof Error ? err.message : "Failed to save profile"
      );
    } finally {
      setSaving(false);
    }
  };

  if (loadingAuth) {
    return (
      <div className="mx-auto flex h-64 max-w-5xl items-center justify-center text-xs text-stone-500">
        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
        Loading profile...
      </div>
    );
  }

  if (!user) {
    return (
      <div className="mx-auto max-w-md px-4 py-16">
        <div className="rounded-2xl border border-stone-200 bg-white p-6 text-center shadow-2xs space-y-4">
          <UserIcon className="mx-auto h-10 w-10 text-stone-300" />
          <div className="space-y-1">
            <h1 className="text-base font-semibold text-stone-900">
              Sign in to view your Profile
            </h1>
            <p className="text-xs text-stone-500">
              Track your asset usage, set style preferences, and receive
              personalized outfit recommendations.
            </p>
          </div>
          <div className="flex justify-center gap-2">
            <Link
              href="/login"
              className="rounded-lg border border-stone-200 px-4 py-2 text-xs font-medium text-stone-800 hover:bg-stone-50"
            >
              Sign In
            </Link>
            <Link
              href="/signup"
              className="rounded-lg bg-stone-900 px-4 py-2 text-xs font-medium text-white hover:bg-stone-800"
            >
              Create Account
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (loadingProfile) {
    return (
      <div className="mx-auto flex h-64 max-w-5xl items-center justify-center text-xs text-stone-500">
        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
        Loading profile...
      </div>
    );
  }

  const stats = profileData?.activityStats;
  const learned = profileData?.learnedInterests;
  const hasLearned =
    learned &&
    (learned.topVibes.length > 0 ||
      learned.topStyles.length > 0 ||
      learned.topColors.length > 0 ||
      learned.topMaterials.length > 0 ||
      learned.topCategories.length > 0);

  return (
    <div className="mx-auto max-w-[1400px] px-4 py-6 sm:px-6 space-y-6">
      {/* Header Banner */}
      <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-2xs flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div
            className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl text-lg font-semibold text-white"
            style={{ backgroundColor: avatarColor }}
          >
            {user.name.slice(0, 1).toUpperCase()}
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-lg font-semibold text-stone-900">
                {user.name}
              </h1>
              <span
                className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider ${roleBadgeStyle(
                  user.role
                )}`}
              >
                <ShieldCheck className="h-3 w-3" />
                {user.role}
              </span>
            </div>
            <p className="text-xs text-stone-500">{user.email}</p>
            {user.bio && (
              <p className="mt-1 text-xs text-stone-700">{user.bio}</p>
            )}
          </div>
        </div>

        <Link
          href="/"
          className="inline-flex items-center gap-1.5 rounded-lg bg-stone-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-stone-800"
        >
          <Layers className="h-3.5 w-3.5" />
          Open Personalized Builder
        </Link>
      </div>

      {/* Metrics Row */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        <div className="rounded-xl border border-stone-200 bg-white p-3.5">
          <p className="text-[11px] text-stone-500">Unique Assets Used</p>
          <p className="mt-1 text-xl font-semibold text-stone-900">
            {stats?.uniqueAssetsUsedCount ?? 0}
          </p>
        </div>
        <div className="rounded-xl border border-stone-200 bg-white p-3.5">
          <p className="text-[11px] text-stone-500">Builder Selections</p>
          <p className="mt-1 text-xl font-semibold text-stone-900">
            {stats?.selectionsCount ?? 0}
          </p>
        </div>
        <div className="rounded-xl border border-stone-200 bg-white p-3.5">
          <p className="text-[11px] text-stone-500">Saved Outfits</p>
          <p className="mt-1 text-xl font-semibold text-stone-900">
            {stats?.outfitsCount ?? 0}
          </p>
        </div>
        <div className="rounded-xl border border-stone-200 bg-white p-3.5">
          <p className="text-[11px] text-stone-500">AI Studio Renders</p>
          <p className="mt-1 text-xl font-semibold text-stone-900">
            {stats?.generationsCount ?? 0}
          </p>
        </div>
        <div className="rounded-xl border border-stone-200 bg-white p-3.5">
          <p className="text-[11px] text-stone-500">Uploaded Assets</p>
          <p className="mt-1 text-xl font-semibold text-stone-900">
            {stats?.assetsContributedCount ?? 0}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
        {/* LEFT: Editable Profile & Explicit Interests */}
        <section className="lg:col-span-7 rounded-2xl border border-stone-200 bg-white p-5 shadow-2xs space-y-4">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-amber-700" />
            <h2 className="text-sm font-semibold text-stone-900">
              Profile &amp; Recommendation Interests
            </h2>
          </div>

          <form onSubmit={handleSave} className="space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-[11px] font-medium text-stone-700 mb-1">
                  Display Name
                </label>
                <input
                  type="text"
                  required
                  minLength={2}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full rounded-lg border border-stone-200 bg-stone-50 px-3 py-1.5 text-xs text-stone-900 focus:border-stone-400 focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-[11px] font-medium text-stone-700 mb-1">
                  Avatar Color
                </label>
                <div className="flex items-center gap-2 pt-1">
                  {AVATAR_SWATCHES.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      onClick={() => setAvatarColor(hex)}
                      aria-label={`Select color ${hex}`}
                      className={`h-6 w-6 rounded-full border-2 transition-transform ${
                        avatarColor === hex
                          ? "border-amber-500 scale-110"
                          : "border-white shadow-xs"
                      }`}
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                </div>
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-stone-700 mb-1">
                Styling Focus / Bio
              </label>
              <input
                type="text"
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                placeholder="Describe what looks, moods, or collections you focus on..."
                className="w-full rounded-lg border border-stone-200 bg-stone-50 px-3 py-1.5 text-xs text-stone-900 focus:border-stone-400 focus:bg-white focus:outline-none"
              />
            </div>

            <InterestTagPicker
              preferences={preferences}
              onChange={setPreferences}
            />

            {saveError && (
              <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                {saveError}
              </p>
            )}
            {saveMessage && (
              <p className="flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                {saveMessage}
              </p>
            )}

            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-lg bg-stone-900 px-4 py-2 text-xs font-medium text-white hover:bg-stone-800 disabled:opacity-50"
            >
              {saving ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Save className="h-3.5 w-3.5" />
              )}
              Save Preferences
            </button>
          </form>
        </section>

        {/* RIGHT: Learned Taste Profile + Recent Personal Outfits & Renders */}
        <section className="lg:col-span-5 space-y-4">
          <div className="rounded-2xl border border-amber-200/80 bg-gradient-to-br from-amber-50/60 via-white to-white p-5 space-y-3">
            <div className="flex items-center gap-2">
              <TrendingUp className="h-4 w-4 text-amber-700" />
              <h2 className="text-sm font-semibold text-stone-900">
                Learned Taste Profile
              </h2>
            </div>
            <p className="text-[11px] text-stone-500">
              Automatically inferred from assets you add, save in outfits, and
              render with AI.
            </p>

            {!hasLearned ? (
              <p className="rounded-xl border border-dashed border-stone-200 bg-white/80 p-4 text-xs text-stone-500">
                Start building outfits or generating renders on{" "}
                <Link href="/" className="font-medium text-stone-900 underline">
                  Outfit Builder
                </Link>{" "}
                to grow your learned aesthetic profile.
              </p>
            ) : (
              <div className="space-y-2.5 text-[11px]">
                {[
                  { title: "Top Categories", items: learned.topCategories },
                  { title: "Top Vibes", items: learned.topVibes },
                  { title: "Top Colors", items: learned.topColors },
                  { title: "Top Materials", items: learned.topMaterials },
                  { title: "Top Styles", items: learned.topStyles },
                ]
                  .filter((g) => g.items.length > 0)
                  .map((group) => (
                    <div key={group.title} className="space-y-1">
                      <span className="font-medium text-stone-600">
                        {group.title}
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {group.items.map((entry) => (
                          <span
                            key={`${group.title}-${entry.label}`}
                            className="rounded-full border border-amber-200 bg-white px-2.5 py-0.5 text-[11px] font-medium text-stone-800"
                          >
                            {entry.label}{" "}
                            <span className="text-amber-700">
                              ({entry.score})
                            </span>
                          </span>
                        ))}
                      </div>
                    </div>
                  ))}
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-stone-200 bg-white p-5 space-y-3">
            <div className="flex items-center gap-2">
              <FolderOpen className="h-4 w-4 text-stone-700" />
              <h2 className="text-sm font-semibold text-stone-900">
                Your Recent Saved Outfits ({profileData?.recentOutfits.length ?? 0})
              </h2>
            </div>
            {(profileData?.recentOutfits.length ?? 0) === 0 ? (
              <p className="text-xs text-stone-500">
                No saved outfits yet under your account.
              </p>
            ) : (
              <ul className="space-y-1.5 text-xs">
                {profileData!.recentOutfits.map((outfit) => (
                  <li
                    key={outfit.id}
                    className="rounded-lg border border-stone-200 bg-stone-50 px-3 py-2"
                  >
                    <p className="font-medium text-stone-900">{outfit.title}</p>
                    {outfit.notes && (
                      <p className="text-[11px] text-stone-500 truncate">
                        {outfit.notes}
                      </p>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="rounded-2xl border border-stone-200 bg-white p-5 space-y-3">
            <div className="flex items-center gap-2">
              <Wand2 className="h-4 w-4 text-stone-700" />
              <h2 className="text-sm font-semibold text-stone-900">
                Your Recent AI Renders ({profileData?.recentGenerations.length ?? 0})
              </h2>
            </div>
            {(profileData?.recentGenerations.length ?? 0) === 0 ? (
              <p className="text-xs text-stone-500">
                No AI renders generated under your account yet.
              </p>
            ) : (
              <div className="grid grid-cols-4 gap-2">
                {profileData!.recentGenerations.map((gen) => (
                  <div
                    key={gen.id}
                    className="aspect-[3/4] overflow-hidden rounded-lg border border-stone-200 bg-stone-100 flex items-center justify-center text-[10px] text-stone-500"
                  >
                    {gen.image_url ? (
                      <img
                        src={gen.image_url}
                        alt={gen.provider}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <span className="px-1 text-center">{gen.status}</span>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
