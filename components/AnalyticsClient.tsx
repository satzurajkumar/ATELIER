"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import {
  Activity,
  AlertTriangle,
  BarChart3,
  Cpu,
  Eye,
  FolderKanban,
  Layers,
  Loader2,
  Lock,
  LogIn,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  UserPlus,
  Users,
} from "lucide-react";
import type { StudioAnalyticsReport } from "@/lib/analytics";
import { canAccessAssetManager, canViewAnalytics, type UserRole } from "@/lib/types";
import { useAuth } from "./AuthProvider";

const SHORT_MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
] as const;

function formatUtcDay(isoDate: string): string {
  const parts = isoDate.slice(0, 10).split("-");
  if (parts.length !== 3) return isoDate;
  const monthIdx = Number(parts[1]) - 1;
  const day = Number(parts[2]);
  const monthName = SHORT_MONTHS[monthIdx] ?? parts[1];
  return `${monthName} ${day}`;
}

function formatUtcTimestamp(iso: string | null): string {
  if (!iso) return "Never";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  const monthName = SHORT_MONTHS[d.getUTCMonth()] ?? "";
  const day = d.getUTCDate();
  const year = d.getUTCFullYear();
  return `${monthName} ${day}, ${year}`;
}

function roleBadgeClass(role: UserRole): string {
  if (role === "admin") {
    return "border-amber-200 bg-amber-50 text-amber-800";
  }
  if (role === "contributor") {
    return "border-sky-200 bg-sky-50 text-sky-800";
  }
  return "border-stone-200 bg-stone-100 text-stone-700";
}

function retentionStageClass(
  stage: StudioAnalyticsReport["retention"]["users"][number]["retention_stage"]
): string {
  if (stage === "Returning") {
    return "border-emerald-200 bg-emerald-50 text-emerald-700";
  }
  if (stage === "Single Day") {
    return "border-amber-200 bg-amber-50 text-amber-700";
  }
  return "border-stone-200 bg-stone-100 text-stone-600";
}

export function AnalyticsClient() {
  const { user, loadingAuth } = useAuth();
  const [rangeDays, setRangeDays] = useState<7 | 30 | 90>(30);
  const [report, setReport] = useState<StudioAnalyticsReport | null>(null);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [loadingReport, setLoadingReport] = useState(false);
  const [refreshTick, setRefreshTick] = useState(0);

  const isAdmin = canViewAnalytics(user?.role);

  useEffect(() => {
    if (loadingAuth || !isAdmin) return;
    let cancelled = false;

    fetch(`/api/analytics?range=${rangeDays}`, { cache: "no-store" })
      .then(async (res) => {
        const json = await res.json();
        if (!res.ok) {
          throw new Error(json.error || `Failed to load analytics (${res.status})`);
        }
        return json as StudioAnalyticsReport;
      })
      .then((data) => {
        if (!cancelled) {
          setReport(data);
          setFetchError(null);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setFetchError(
            err instanceof Error ? err.message : "Unable to load studio analytics"
          );
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoadingReport(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [loadingAuth, isAdmin, rangeDays, refreshTick]);

  const maxDailyVisits = useMemo(() => {
    if (!report) return 1;
    return Math.max(1, ...report.dailySeries.map((d) => d.visits));
  }, [report]);

  const maxCategoryInteractions = useMemo(() => {
    if (!report) return 1;
    return Math.max(
      1,
      ...report.assetUsage.byCategory.map((c) => c.totalInteractions)
    );
  }, [report]);

  const maxBucketCount = useMemo(() => {
    if (!report) return 1;
    return Math.max(1, ...report.retention.multiDayBuckets.map((b) => b.count));
  }, [report]);

  const handleRangeChange = (nextRange: 7 | 30 | 90) => {
    if (nextRange === rangeDays) return;
    setLoadingReport(true);
    setFetchError(null);
    setRangeDays(nextRange);
  };

  const handleRefresh = () => {
    setLoadingReport(true);
    setFetchError(null);
    setRefreshTick((n) => n + 1);
  };

  if (loadingAuth) {
    return (
      <div className="mx-auto flex h-72 max-w-5xl items-center justify-center text-xs text-stone-500">
        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
        Checking workspace permissions...
      </div>
    );
  }

  if (!user) {
    return (
      <div className="mx-auto max-w-lg px-4 py-16">
        <div className="rounded-2xl border border-stone-200 bg-white p-6 text-center shadow-xs space-y-4">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-stone-100 text-stone-700">
            <LogIn className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-base font-semibold text-stone-900">
              Sign In Required
            </h1>
            <p className="mt-1 text-xs text-stone-500">
              Studio Analytics is available only to the signed-in Main Admin account.
            </p>
          </div>
          <div className="flex items-center justify-center gap-2">
            <Link
              href="/login"
              className="inline-flex items-center gap-1.5 rounded-lg bg-stone-900 px-4 py-2 text-xs font-medium text-white hover:bg-stone-800"
            >
              <LogIn className="h-3.5 w-3.5" />
              Sign In
            </Link>
            <Link
              href="/signup"
              className="inline-flex items-center gap-1.5 rounded-lg border border-stone-200 bg-white px-4 py-2 text-xs font-medium text-stone-700 hover:bg-stone-50"
            >
              <UserPlus className="h-3.5 w-3.5" />
              Sign Up
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <div className="mx-auto max-w-lg px-4 py-16">
        <div className="rounded-2xl border border-amber-200 bg-white p-6 text-center shadow-xs space-y-4">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-50 text-amber-700">
            <Lock className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-base font-semibold text-stone-900">
              Access Restricted
            </h1>
            <p className="mt-1 text-xs leading-relaxed text-stone-600">
              Signed in as <span className="font-semibold">{user.name}</span>{" "}
              (<span className="uppercase">{user.role}</span>). User visit logs,
              retention cohorts, and studio asset usage analytics are visible only to the{" "}
              <span className="font-semibold text-stone-900">admin</span> account.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 rounded-lg bg-stone-900 px-4 py-2 text-xs font-medium text-white hover:bg-stone-800"
            >
              <Layers className="h-3.5 w-3.5" />
              Back to Outfit Builder
            </Link>
            {canAccessAssetManager(user.role) && (
              <Link
                href="/admin"
                className="inline-flex items-center gap-1.5 rounded-lg border border-stone-200 bg-white px-4 py-2 text-xs font-medium text-stone-700 hover:bg-stone-50"
              >
                <FolderKanban className="h-3.5 w-3.5" />
                Contributor Studio
              </Link>
            )}
          </div>
        </div>
      </div>
    );
  }

  const isInitialLoading = report === null && !fetchError;

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6 space-y-6">
      {/* Header Bar */}
      <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-2xs flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-stone-900 text-white">
              <BarChart3 className="h-4 w-4" />
            </span>
            <h1 className="text-lg font-semibold tracking-tight text-stone-900">
              Studio Analytics
            </h1>
            <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-amber-800">
              <ShieldCheck className="h-3 w-3" />
              Admin Only
            </span>
          </div>
          <p className="text-xs text-stone-500">
            Track visitor traffic, DAU/WAU/MAU retention cohorts, and catalog asset performance across your ATELIER workspace.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            className="inline-flex items-center rounded-lg border border-stone-200 bg-stone-50 p-0.5"
            role="group"
            aria-label="Analytics date range"
          >
            {([7, 30, 90] as const).map((days) => (
              <button
                key={days}
                type="button"
                onClick={() => handleRangeChange(days)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                  rangeDays === days
                    ? "bg-white text-stone-900 shadow-xs"
                    : "text-stone-600 hover:text-stone-900"
                }`}
              >
                {days}d
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={handleRefresh}
            disabled={loadingReport}
            className="inline-flex items-center gap-1.5 rounded-lg border border-stone-200 bg-white px-3 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-50 disabled:opacity-50"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${loadingReport ? "animate-spin" : ""}`}
            />
            Refresh
          </button>

          <Link
            href="/admin"
            className="inline-flex items-center gap-1.5 rounded-lg bg-stone-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-stone-800"
          >
            <FolderKanban className="h-3.5 w-3.5" />
            Manage Assets & Roles
          </Link>
        </div>
      </div>

      {fetchError && (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>{fetchError}</span>
          </div>
          <button
            type="button"
            onClick={handleRefresh}
            className="rounded-md border border-red-200 bg-white px-2.5 py-1 font-medium text-red-700 hover:bg-red-50"
          >
            Retry
          </button>
        </div>
      )}

      {isInitialLoading && (
        <div className="flex h-64 items-center justify-center rounded-2xl border border-stone-200 bg-white text-xs text-stone-500">
          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
          Aggregating studio traffic, cohorts, and asset telemetry...
        </div>
      )}

      {report && (
        <>
          {/* KPI Row */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-2xl border border-stone-200 bg-white p-4 shadow-2xs">
              <div className="flex items-center justify-between text-stone-500">
                <span className="text-[11px] font-medium uppercase tracking-wider">
                  Total Visits ({report.rangeDays}d)
                </span>
                <Eye className="h-4 w-4 text-stone-400" />
              </div>
              <div className="mt-2 flex items-baseline gap-2">
                <span className="text-2xl font-semibold tracking-tight text-stone-900">
                  {report.overview.totalVisits}
                </span>
                <span className="text-xs font-medium text-stone-500">
                  {report.overview.uniqueVisitors} unique visitors
                </span>
              </div>
              <p className="mt-1.5 text-[11px] text-stone-500">
                {report.overview.signedInVisits} signed-in · {report.overview.guestVisits} guest visits
              </p>
            </div>

            <div className="rounded-2xl border border-stone-200 bg-white p-4 shadow-2xs">
              <div className="flex items-center justify-between text-stone-500">
                <span className="text-[11px] font-medium uppercase tracking-wider">
                  DAU / WAU / MAU
                </span>
                <Users className="h-4 w-4 text-stone-400" />
              </div>
              <div className="mt-2 flex items-baseline gap-1.5 text-2xl font-semibold tracking-tight text-stone-900">
                <span>{report.overview.dau}</span>
                <span className="text-sm font-normal text-stone-400">/</span>
                <span>{report.overview.wau}</span>
                <span className="text-sm font-normal text-stone-400">/</span>
                <span>{report.overview.mau}</span>
              </div>
              <p className="mt-1.5 text-[11px] text-stone-500">
                {report.overview.totalUsers} users total · {report.overview.newUsersInRange} joined in {report.rangeDays}d
              </p>
            </div>

            <div className="rounded-2xl border border-stone-200 bg-white p-4 shadow-2xs">
              <div className="flex items-center justify-between text-stone-500">
                <span className="text-[11px] font-medium uppercase tracking-wider">
                  Returning Visitors
                </span>
                <TrendingUp className="h-4 w-4 text-emerald-600" />
              </div>
              <div className="mt-2 flex items-baseline gap-2">
                <span className="text-2xl font-semibold tracking-tight text-stone-900">
                  {report.retention.returningVisitorsRatePct}%
                </span>
                <span className="text-xs font-medium text-emerald-700">
                  {report.retention.returningVisitorsCount} multi-day
                </span>
              </div>
              <p className="mt-1.5 text-[11px] text-stone-500">
                {report.retention.singleDayVisitorsCount} single-day visitors in window
              </p>
            </div>

            <div className="rounded-2xl border border-stone-200 bg-white p-4 shadow-2xs">
              <div className="flex items-center justify-between text-stone-500">
                <span className="text-[11px] font-medium uppercase tracking-wider">
                  Asset & Studio Usage
                </span>
                <Sparkles className="h-4 w-4 text-amber-600" />
              </div>
              <div className="mt-2 flex items-baseline gap-2">
                <span className="text-2xl font-semibold tracking-tight text-stone-900">
                  {report.overview.totalSelections}
                </span>
                <span className="text-xs font-medium text-stone-500">
                  asset picks
                </span>
              </div>
              <p className="mt-1.5 text-[11px] text-stone-500">
                {report.overview.totalOutfits} saved outfits · {report.overview.completedGenerations}/{report.overview.totalGenerations} AI renders
              </p>
            </div>
          </div>

          {/* Daily Trend + Cohort Retention */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            {/* Daily Trend */}
            <div className="lg:col-span-2 rounded-2xl border border-stone-200 bg-white p-5 shadow-2xs flex flex-col justify-between space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-semibold text-stone-900">
                    Daily Visits & Studio Creations
                  </h2>
                  <p className="text-xs text-stone-500">
                    Visits per day alongside asset selections, outfits saved, and AI renders
                  </p>
                </div>
                <div className="flex items-center gap-3 text-[11px] text-stone-500">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-xs bg-stone-900" />
                    Visits
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-xs bg-amber-500" />
                    Unique
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-xs bg-emerald-500" />
                    Selections
                  </span>
                </div>
              </div>

              {report.dailySeries.length === 0 ? (
                <div className="flex h-44 items-center justify-center rounded-xl border border-dashed border-stone-200 text-xs text-stone-400">
                  No visit activity recorded in the selected window yet.
                </div>
              ) : (
                <div className="space-y-2">
                  <div className="flex h-44 items-end gap-1 rounded-xl border border-stone-100 bg-stone-50/70 px-3 pt-4 pb-2">
                    {report.dailySeries.map((day) => {
                      const visitPct = Math.round(
                        (day.visits / maxDailyVisits) * 100
                      );
                      const uniquePct = Math.round(
                        (day.uniqueVisitors / maxDailyVisits) * 100
                      );
                      const title = `${formatUtcDay(day.date)}: ${day.visits} visits (${day.uniqueVisitors} unique), ${day.selections} selections, ${day.outfits} outfits, ${day.generations} renders`;

                      return (
                        <div
                          key={day.date}
                          title={title}
                          className="group relative flex h-full flex-1 flex-col items-center justify-end gap-0.5"
                        >
                          <div className="flex h-full w-full items-end justify-center gap-0.5">
                            <div
                              className="w-full max-w-[14px] rounded-t-sm bg-stone-900 transition-opacity group-hover:opacity-80"
                              style={{
                                height: `${day.visits > 0 ? Math.max(6, visitPct) : 2}%`,
                                opacity: day.visits > 0 ? 1 : 0.15,
                              }}
                            />
                            {day.uniqueVisitors > 0 && (
                              <div
                                className="hidden sm:block w-full max-w-[8px] rounded-t-sm bg-amber-500"
                                style={{ height: `${Math.max(6, uniquePct)}%` }}
                              />
                            )}
                          </div>
                          {day.selections > 0 && (
                            <span
                              className="h-1 w-full max-w-[14px] rounded-full bg-emerald-500"
                              aria-hidden="true"
                            />
                          )}
                        </div>
                      );
                    })}
                  </div>
                  <div className="flex items-center justify-between text-[10px] font-mono text-stone-400 px-1">
                    <span>{formatUtcDay(report.dailySeries[0].date)}</span>
                    {report.dailySeries.length > 2 && (
                      <span>
                        {formatUtcDay(
                          report.dailySeries[
                            Math.floor(report.dailySeries.length / 2)
                          ].date
                        )}
                      </span>
                    )}
                    <span>
                      {formatUtcDay(
                        report.dailySeries[report.dailySeries.length - 1].date
                      )}
                    </span>
                  </div>
                </div>
              )}
            </div>

            {/* Retention & Cohorts */}
            <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-2xs space-y-5">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-sm font-semibold text-stone-900">
                    Retention Cohorts
                  </h2>
                  <p className="text-xs text-stone-500">
                    Registered user return rates & visit frequency
                  </p>
                </div>
                <Activity className="h-4 w-4 text-stone-400" />
              </div>

              <div className="space-y-3">
                {[
                  {
                    label: "Day-1 User Retention",
                    hint: "Returned 1+ days after signup",
                    metric: report.retention.userDay1Retention,
                    barClass: "bg-emerald-600",
                  },
                  {
                    label: "Day-7 User Retention",
                    hint: "Returned 7+ days after signup",
                    metric: report.retention.userDay7Retention,
                    barClass: "bg-amber-600",
                  },
                ].map((cohort) => (
                  <div
                    key={cohort.label}
                    className="rounded-xl border border-stone-100 bg-stone-50/70 p-3 space-y-1.5"
                  >
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-xs font-medium text-stone-900">
                          {cohort.label}
                        </p>
                        <p className="text-[10px] text-stone-500">
                          {cohort.hint}
                        </p>
                      </div>
                      <div className="text-right">
                        <span className="text-sm font-semibold text-stone-900">
                          {cohort.metric.ratePct}%
                        </span>
                        <p className="text-[10px] text-stone-500">
                          {cohort.metric.retainedCount}/{cohort.metric.eligibleCount} users
                        </p>
                      </div>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-stone-200">
                      <div
                        className={`h-full rounded-full ${cohort.barClass}`}
                        style={{ width: `${Math.min(100, cohort.metric.ratePct)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>

              <div className="space-y-2 pt-1">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-stone-500">
                  Active Days per Visitor ({report.rangeDays}d)
                </p>
                <div className="space-y-2">
                  {report.retention.multiDayBuckets.map((bucket) => (
                    <div key={bucket.label} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-stone-700">{bucket.label}</span>
                        <span className="font-mono text-stone-600">
                          {bucket.count}
                        </span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-stone-100">
                        <div
                          className="h-full rounded-full bg-stone-800"
                          style={{
                            width: `${
                              bucket.count > 0
                                ? Math.max(
                                    6,
                                    Math.round(
                                      (bucket.count / maxBucketCount) * 100
                                    )
                                  )
                                : 0
                            }%`,
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Top Routes & Category Usage */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            {/* Top Routes */}
            <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-2xs space-y-4">
              <div>
                <h2 className="text-sm font-semibold text-stone-900">
                  Top Visited Pages
                </h2>
                <p className="text-xs text-stone-500">
                  Most visited routes across ATELIER (excluding /analytics)
                </p>
              </div>
              {report.topRoutes.length === 0 ? (
                <p className="py-6 text-center text-xs text-stone-400">
                  No route visits tracked yet in this range.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-stone-100 text-[11px] uppercase tracking-wider text-stone-400">
                        <th className="pb-2 font-medium">Route</th>
                        <th className="pb-2 font-medium text-right">Visits</th>
                        <th className="pb-2 font-medium text-right">
                          Unique Visitors
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-stone-100">
                      {report.topRoutes.map((route) => (
                        <tr key={route.path} className="hover:bg-stone-50/70">
                          <td className="py-2.5 font-mono text-stone-800">
                            {route.path}
                          </td>
                          <td className="py-2.5 text-right font-medium text-stone-900">
                            {route.visits}
                          </td>
                          <td className="py-2.5 text-right text-stone-600">
                            {route.uniqueVisitors}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Category Usage */}
            <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-2xs space-y-4">
              <div>
                <h2 className="text-sm font-semibold text-stone-900">
                  Asset Usage by Category
                </h2>
                <p className="text-xs text-stone-500">
                  Total selections, saved outfit inclusions, and renders per asset category
                </p>
              </div>
              {report.assetUsage.byCategory.length === 0 ? (
                <p className="py-6 text-center text-xs text-stone-400">
                  No category usage recorded yet.
                </p>
              ) : (
                <div className="space-y-3">
                  {report.assetUsage.byCategory.map((cat) => (
                    <div key={cat.key} className="space-y-1">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div className="flex items-center gap-2">
                          <span className="font-medium text-stone-900">
                            {cat.label}
                          </span>
                          <span className="rounded-full bg-stone-100 px-2 py-0.5 text-[10px] text-stone-600">
                            {cat.assetCount} assets
                          </span>
                        </div>
                        <div className="flex items-center gap-2.5 text-[11px] text-stone-500">
                          <span>{cat.selectionCount} picks</span>
                          <span>{cat.outfitCount} outfits</span>
                          <span>{cat.generationCount} renders</span>
                          <span className="font-semibold text-stone-900">
                            {cat.totalInteractions}
                          </span>
                        </div>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-stone-100">
                        <div
                          className="h-full rounded-full bg-amber-600"
                          style={{
                            width: `${
                              cat.totalInteractions > 0
                                ? Math.max(
                                    4,
                                    Math.round(
                                      (cat.totalInteractions /
                                        maxCategoryInteractions) *
                                        100
                                    )
                                  )
                                : 0
                            }%`,
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Top Used Assets & Side Panels */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            {/* Most Used Assets */}
            <div className="lg:col-span-2 rounded-2xl border border-stone-200 bg-white p-5 shadow-2xs space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-semibold text-stone-900">
                    Top Used Reference Assets
                  </h2>
                  <p className="text-xs text-stone-500">
                    Ranked by weighted engagement score (3x render + 2x outfit save + 1x builder pick)
                  </p>
                </div>
                <span className="text-[11px] text-stone-500">
                  {report.overview.totalActiveAssets} active assets total
                </span>
              </div>

              {report.assetUsage.topAssets.length === 0 ? (
                <p className="py-8 text-center text-xs text-stone-400">
                  No asset picks, outfits, or renders recorded in this window yet.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-stone-100 text-[11px] uppercase tracking-wider text-stone-400">
                        <th className="pb-2 font-medium">Asset</th>
                        <th className="pb-2 font-medium">Category / Slot</th>
                        <th className="pb-2 font-medium text-right">Picks</th>
                        <th className="pb-2 font-medium text-right">Outfits</th>
                        <th className="pb-2 font-medium text-right">Renders</th>
                        <th className="pb-2 font-medium text-right">Score</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-stone-100">
                      {report.assetUsage.topAssets.map((asset) => (
                        <tr key={asset.id} className="hover:bg-stone-50/70">
                          <td className="py-2.5 pr-3">
                            <div className="flex items-center gap-2.5">
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img
                                src={asset.image_url}
                                alt={asset.name}
                                className="h-10 w-10 shrink-0 rounded-lg border border-stone-200 bg-stone-50 object-cover"
                              />
                              <div className="min-w-0">
                                <p className="truncate font-medium text-stone-900 max-w-[200px]">
                                  {asset.name}
                                </p>
                                <span className="inline-block rounded bg-stone-100 px-1.5 py-0.5 text-[9px] font-semibold uppercase text-stone-600">
                                  {asset.file_type === "image/png" ? "PNG" : "WEBP"}
                                </span>
                              </div>
                            </div>
                          </td>
                          <td className="py-2.5 text-stone-600">
                            <span className="capitalize">{asset.category}</span>
                            {asset.slot && (
                              <span className="text-stone-400"> · {asset.slot}</span>
                            )}
                          </td>
                          <td className="py-2.5 text-right font-mono text-stone-700">
                            {asset.selectionCount}
                          </td>
                          <td className="py-2.5 text-right font-mono text-stone-700">
                            {asset.outfitCount}
                          </td>
                          <td className="py-2.5 text-right font-mono text-stone-700">
                            {asset.generationCount}
                          </td>
                          <td className="py-2.5 text-right">
                            <span className="inline-flex rounded-full bg-amber-50 px-2 py-0.5 font-mono text-[11px] font-semibold text-amber-800">
                              {asset.weightedScore}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Unused Assets & AI Render Providers */}
            <div className="space-y-6">
              <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-2xs space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="text-sm font-semibold text-stone-900">
                      Unused Assets ({report.overview.unusedAssetCount})
                    </h2>
                    <p className="text-xs text-stone-500">
                      Zero selections, outfits, or renders in {report.rangeDays}d
                    </p>
                  </div>
                </div>

                {report.assetUsage.unusedAssets.length === 0 ? (
                  <p className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-700">
                    Every active catalog asset has been used in this window.
                  </p>
                ) : (
                  <div className="max-h-64 space-y-2 overflow-y-auto pr-1">
                    {report.assetUsage.unusedAssets.map((item) => (
                      <div
                        key={item.id}
                        className="flex items-center gap-2.5 rounded-xl border border-stone-100 bg-stone-50/70 p-2"
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={item.image_url}
                          alt={item.name}
                          className="h-9 w-9 shrink-0 rounded-md border border-stone-200 bg-white object-cover"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-xs font-medium text-stone-800">
                            {item.name}
                          </p>
                          <p className="truncate text-[10px] capitalize text-stone-500">
                            {item.category}
                            {item.slot ? ` · ${item.slot}` : ""}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-2xs space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="text-sm font-semibold text-stone-900">
                      AI Render Providers
                    </h2>
                    <p className="text-xs text-stone-500">
                      Studio generation jobs by backend provider
                    </p>
                  </div>
                  <Cpu className="h-4 w-4 text-stone-400" />
                </div>

                {report.assetUsage.aiProviders.length === 0 ? (
                  <p className="py-3 text-center text-xs text-stone-400">
                    No AI renders run in this window.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {report.assetUsage.aiProviders.map((prov) => (
                      <div
                        key={prov.provider}
                        className="flex items-center justify-between rounded-xl border border-stone-100 bg-stone-50/70 px-3 py-2 text-xs"
                      >
                        <span className="font-medium capitalize text-stone-800">
                          {prov.provider}
                        </span>
                        <div className="flex items-center gap-2 font-mono text-[11px]">
                          <span className="text-emerald-700">
                            {prov.completed} ok
                          </span>
                          {prov.failed > 0 && (
                            <span className="text-red-600">
                              {prov.failed} err
                            </span>
                          )}
                          <span className="rounded bg-white px-1.5 py-0.5 text-stone-700 border border-stone-200">
                            {prov.total} total
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Per-User Engagement & Retention Table */}
          <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-2xs space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-stone-900">
                  User Engagement & Retention Breakdown
                </h2>
                <p className="text-xs text-stone-500">
                  Per-user visits, active days, asset usage, saved outfits, AI renders, and contributor uploads
                </p>
              </div>
              <span className="text-[11px] text-stone-500">
                {report.retention.users.length} accounts
              </span>
            </div>

            {report.retention.users.length === 0 ? (
              <p className="py-6 text-center text-xs text-stone-400">
                No registered users yet.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-stone-100 text-[11px] uppercase tracking-wider text-stone-400">
                      <th className="pb-2 font-medium">User</th>
                      <th className="pb-2 font-medium">Role</th>
                      <th className="pb-2 font-medium">Retention</th>
                      <th className="pb-2 font-medium text-right">Active Days</th>
                      <th className="pb-2 font-medium text-right">Visits</th>
                      <th className="pb-2 font-medium text-right">Picks</th>
                      <th className="pb-2 font-medium text-right">Outfits</th>
                      <th className="pb-2 font-medium text-right">Renders</th>
                      <th className="pb-2 font-medium text-right">Uploads</th>
                      <th className="pb-2 font-medium text-right">Last Active</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100">
                    {report.retention.users.map((u) => (
                      <tr key={u.id} className="hover:bg-stone-50/70">
                        <td className="py-2.5 pr-3">
                          <div className="flex items-center gap-2.5">
                            <span
                              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold text-white"
                              style={{ backgroundColor: u.avatar_color }}
                            >
                              {u.name.slice(0, 1).toUpperCase()}
                            </span>
                            <div className="min-w-0">
                              <p className="truncate font-medium text-stone-900">
                                {u.name}
                                {!u.is_active && (
                                  <span className="ml-1.5 rounded bg-stone-200 px-1.5 py-0.5 text-[9px] text-stone-600">
                                    Disabled
                                  </span>
                                )}
                              </p>
                              <p className="truncate text-[11px] text-stone-500">
                                {u.email}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="py-2.5 pr-3">
                          <span
                            className={`inline-flex rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider ${roleBadgeClass(
                              u.role
                            )}`}
                          >
                            {u.role}
                          </span>
                        </td>
                        <td className="py-2.5 pr-3">
                          <span
                            className={`inline-flex rounded-full border px-2 py-0.5 text-[10px] font-medium ${retentionStageClass(
                              u.retention_stage
                            )}`}
                          >
                            {u.retention_stage}
                          </span>
                        </td>
                        <td className="py-2.5 text-right font-mono text-stone-800">
                          {u.active_days}
                        </td>
                        <td className="py-2.5 text-right font-mono text-stone-700">
                          {u.visit_count}
                        </td>
                        <td className="py-2.5 text-right font-mono text-stone-700">
                          {u.selection_count}
                        </td>
                        <td className="py-2.5 text-right font-mono text-stone-700">
                          {u.outfit_count}
                        </td>
                        <td className="py-2.5 text-right font-mono text-stone-700">
                          {u.generation_count}
                        </td>
                        <td className="py-2.5 text-right font-mono text-stone-700">
                          {u.assets_uploaded_count}
                        </td>
                        <td className="py-2.5 text-right text-stone-500">
                          {formatUtcTimestamp(u.last_active_at)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
