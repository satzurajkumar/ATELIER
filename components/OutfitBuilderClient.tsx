/* eslint-disable @next/next/no-img-element */
"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Database,
  Download,
  FolderOpen,
  GripVertical,
  Image as ImageIcon,
  Layers,
  Loader2,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Sparkles,
  Trash2,
  TrendingUp,
  Wand2,
  X,
} from "lucide-react";
import { AI_PROVIDER_CATALOG, type AIProviderId } from "@/lib/ai-providers/types";
import { useAuth } from "./AuthProvider";
import {
  getAssetBrowseSection,
  scoreAssetsForRecommendations,
  type AssetRecommendationScore,
  type AssetUsageStats,
  type BrowseSectionMeta,
  type UserRecommendationContext,
} from "@/lib/browse-and-recommend";
import {
  ALL_SLOTS,
  ASSET_CATEGORIES,
  CATEGORY_DEFAULT_SLOTS,
  SEMANTIC_SEARCH_MODES,
  canAccessAssetManager,
  compileOutfitPrompt,
  getAssetDisplayInfo,
  isSingleOccupancySlot,
  type Asset,
  type AssetCategory,
  type Generation,
  type Outfit,
  type SemanticSearchMeta,
  type SemanticSearchMode,
} from "@/lib/types";

interface FilterFacets {
  slots: string[];
  styles: string[];
  materials: string[];
  vibes: string[];
}

interface BrowseShelfGroup {
  meta: BrowseSectionMeta;
  assets: Asset[];
}

const SORT_OPTIONS = [
  { value: "recommended", label: "Recommended (Most Used & Likely)" },
  { value: "newest", label: "Newest" },
  { value: "name", label: "Name (A–Z)" },
  { value: "style", label: "Style" },
  { value: "color", label: "Color" },
  { value: "material", label: "Material" },
  { value: "vibe", label: "Vibe" },
] as const;

function AssetBrowseCard({
  asset,
  variant = "grid",
  isAdded,
  recommendation,
  showRecommendationBadge = false,
  showMatchBadge = false,
  onToggle,
  onDragStart,
}: {
  asset: Asset;
  variant?: "carousel" | "grid";
  isAdded: boolean;
  recommendation?: AssetRecommendationScore;
  showRecommendationBadge?: boolean;
  showMatchBadge?: boolean;
  onToggle: (asset: Asset) => void;
  onDragStart: (e: React.DragEvent<HTMLElement>, asset: Asset) => void;
}) {
  const isPose = asset.category === "pose";
  const display = getAssetDisplayInfo(asset);
  const singleSlot = isSingleOccupancySlot(asset.slot) || isPose;
  const usageCount = recommendation?.usageCount ?? 0;
  const matchPercent =
    typeof asset.search_score === "number"
      ? Math.max(1, Math.min(100, Math.round(asset.search_score * 100)))
      : null;

  return (
    <article
      draggable
      onDragStart={(e) => onDragStart(e, asset)}
      className={`group flex flex-col overflow-hidden rounded-xl border bg-white transition-all cursor-grab active:cursor-grabbing ${
        variant === "carousel" ? "w-[174px] sm:w-[194px] shrink-0 snap-start" : "w-full"
      } ${
        isAdded
          ? "border-stone-900 ring-1 ring-stone-900 shadow-sm"
          : "border-stone-200 hover:border-stone-300 hover:shadow-md"
      }`}
    >
      <div className="relative aspect-[4/5] w-full overflow-hidden bg-studio-checker">
        <img
          src={asset.image_url}
          alt={asset.name}
          className="h-full w-full object-contain p-2 transition-transform duration-200 group-hover:scale-[1.03]"
          loading="lazy"
        />
        <div className="absolute left-2 top-2 flex flex-wrap gap-1 max-w-[82%]">
          <span className="rounded-md bg-stone-900/85 px-2 py-0.5 text-[10px] font-medium uppercase tracking-wider text-white backdrop-blur-xs">
            {asset.slot}
          </span>
          <span
            title={
              singleSlot
                ? "Single-occupancy slot (replaces existing)"
                : "Multi-occupancy slot"
            }
            className="rounded-md bg-white/90 px-1.5 py-0.5 text-[10px] font-medium text-stone-600 border border-stone-200/80"
          >
            {singleSlot ? "1×" : "∞"}
          </span>
          {usageCount > 0 && (
            <span
              title={`Used in ${usageCount} outfits, renders, or selections`}
              className="rounded-md bg-amber-900/85 px-1.5 py-0.5 text-[10px] font-medium text-amber-50 backdrop-blur-xs"
            >
              {usageCount}×
            </span>
          )}
          {showMatchBadge && matchPercent !== null && (
            <span
              title={`Semantic match score (${Math.round((asset.semantic_score ?? 0) * 100)}% vector similarity)`}
              className="rounded-md bg-emerald-700/90 px-1.5 py-0.5 text-[10px] font-semibold text-white backdrop-blur-xs"
            >
              {matchPercent}% match
            </span>
          )}
        </div>
        <span className="absolute right-2 top-2 rounded-md bg-white/80 p-1 text-stone-400 opacity-0 transition-opacity group-hover:opacity-100">
          <GripVertical className="h-3.5 w-3.5" />
        </span>
      </div>

      <div className="flex flex-1 flex-col justify-between p-2.5 sm:p-3 space-y-2">
        <div className="space-y-1.5">
          <div className="flex items-start justify-between gap-1.5">
            <h3 className="line-clamp-1 text-xs font-semibold text-stone-900">
              {asset.name}
            </h3>
            {display.showColorSwatch && asset.color_hex && (
              <span
                title={asset.color_name || asset.color_hex}
                className="mt-0.5 h-3 w-3 shrink-0 rounded-full border border-stone-300"
                style={{ backgroundColor: asset.color_hex }}
              />
            )}
          </div>

          {showRecommendationBadge && recommendation?.reason && (
            <div className="flex items-center">
              <span className="inline-flex max-w-full items-center gap-1 truncate rounded-md bg-amber-50 px-1.5 py-0.5 text-[10px] font-medium text-amber-900 border border-amber-200/80">
                <Sparkles className="h-2.5 w-2.5 shrink-0 text-amber-600" />
                <span className="truncate">{recommendation.reason}</span>
              </span>
            </div>
          )}

          <div className="flex flex-wrap gap-1">
            {display.badges.slice(0, 2).map((badge, idx) => (
              <span
                key={`${badge}-${idx}`}
                className="rounded bg-stone-100 px-1.5 py-0.5 text-[10px] text-stone-600 max-w-full truncate"
              >
                {badge}
              </span>
            ))}
            {asset.vibe && (
              <span className="rounded bg-stone-50 px-1.5 py-0.5 text-[10px] text-stone-600 border border-stone-200/80 truncate max-w-full">
                {asset.vibe}
              </span>
            )}
          </div>

          {variant === "grid" && display.notes && (
            <p className="line-clamp-2 text-[10px] leading-snug text-stone-500">
              {display.notes}
            </p>
          )}
        </div>

        <button
          type="button"
          onClick={() => onToggle(asset)}
          className={`flex w-full items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-medium transition-colors ${
            isAdded
              ? "bg-stone-900 text-white hover:bg-stone-800"
              : "border border-stone-200 bg-stone-50 text-stone-800 hover:bg-stone-100"
          }`}
        >
          {isAdded ? (
            <>
              <Check className="h-3.5 w-3.5" />
              Added
            </>
          ) : (
            <>
              <Plus className="h-3.5 w-3.5" />
              Add
            </>
          )}
        </button>
      </div>
    </article>
  );
}

function AssetCarouselShelf({
  shelfId,
  title,
  count,
  subtitle,
  accent = "default",
  assets,
  scoresById,
  selectedIds,
  showAllRecommendationBadges = false,
  onToggleAsset,
  onDragStart,
  onViewAll,
}: {
  shelfId: string;
  title: string;
  count: number;
  subtitle?: string;
  accent?: "recommended" | "default";
  assets: Asset[];
  scoresById: Record<string, AssetRecommendationScore>;
  selectedIds: Set<string>;
  showAllRecommendationBadges?: boolean;
  onToggleAsset: (asset: Asset) => void;
  onDragStart: (e: React.DragEvent<HTMLElement>, asset: Asset) => void;
  onViewAll: () => void;
}) {
  const railRef = useRef<HTMLDivElement | null>(null);

  const scrollRail = (direction: -1 | 1) => {
    const el = railRef.current;
    if (!el) return;
    el.scrollBy({ left: direction * 420, behavior: "smooth" });
  };

  return (
    <section
      aria-label={title}
      data-shelf={shelfId}
      className={`rounded-2xl border p-4 shadow-2xs space-y-3 ${
        accent === "recommended"
          ? "border-amber-200/90 bg-gradient-to-br from-amber-50/60 via-white to-white"
          : "border-stone-200 bg-white"
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            {accent === "recommended" && (
              <TrendingUp className="h-4 w-4 shrink-0 text-amber-700" />
            )}
            <h2 className="text-sm font-semibold tracking-tight text-stone-900">
              {title}
            </h2>
            <span
              className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                accent === "recommended"
                  ? "bg-amber-100 text-amber-900"
                  : "bg-stone-100 text-stone-600"
              }`}
            >
              {count}
            </span>
          </div>
          {subtitle && (
            <p className="mt-0.5 truncate text-[11px] text-stone-500">
              {subtitle}
            </p>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          <div className="hidden sm:flex items-center gap-1">
            <button
              type="button"
              onClick={() => scrollRail(-1)}
              aria-label={`Scroll ${title} left`}
              className="rounded-lg border border-stone-200 bg-white p-1.5 text-stone-600 hover:bg-stone-100 hover:text-stone-900"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => scrollRail(1)}
              aria-label={`Scroll ${title} right`}
              className="rounded-lg border border-stone-200 bg-white p-1.5 text-stone-600 hover:bg-stone-100 hover:text-stone-900"
            >
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>

          <button
            type="button"
            onClick={onViewAll}
            className="inline-flex items-center gap-1 rounded-lg border border-stone-200 bg-stone-50 px-2.5 py-1.5 text-[11px] font-medium text-stone-800 hover:border-stone-300 hover:bg-stone-100"
          >
            View All
            <ArrowRight className="h-3 w-3" />
          </button>
        </div>
      </div>

      <div
        ref={railRef}
        className="flex gap-3 overflow-x-auto scroll-smooth snap-x snap-mandatory pb-2 scrollbar-thin-horizontal"
      >
        {assets.map((asset) => {
          const score = scoresById[asset.id];
          return (
            <AssetBrowseCard
              key={asset.id}
              asset={asset}
              variant="carousel"
              isAdded={selectedIds.has(asset.id)}
              recommendation={score}
              showRecommendationBadge={
                showAllRecommendationBadges ||
                Boolean(score?.isTopPickInSection) ||
                Boolean(score && score.usageCount > 0)
              }
              onToggle={onToggleAsset}
              onDragStart={onDragStart}
            />
          );
        })}
      </div>
    </section>
  );
}

const trackedSelectionPairs = new Set<string>();

export function OutfitBuilderClient() {
  const { user, needsAdminSetup, loadingAuth } = useAuth();

  // Gallery state
  const [assets, setAssets] = useState<Asset[]>([]);
  const [facets, setFacets] = useState<FilterFacets>({
    slots: [],
    styles: [],
    materials: [],
    vibes: [],
  });
  const [loadingAssets, setLoadingAssets] = useState(true);
  const [dbError, setDbError] = useState<string | null>(null);

  // Filters, shelf navigation & recommendations
  const [search, setSearch] = useState("");
  const [searchMode, setSearchMode] = useState<SemanticSearchMode>("hybrid");
  const [searchMeta, setSearchMeta] = useState<SemanticSearchMeta | null>(null);
  const [category, setCategory] = useState<string>("");
  const [slotFilter, setSlotFilter] = useState<string>("");
  const [styleFilter, setStyleFilter] = useState<string>("");
  const [materialFilter, setMaterialFilter] = useState<string>("");
  const [vibeFilter, setVibeFilter] = useState<string>("");
  const [sortBy, setSortBy] = useState<string>("recommended");
  const [activeShelf, setActiveShelf] = useState<string | null>(null);
  const [usageMap, setUsageMap] = useState<Record<string, AssetUsageStats>>({});
  const [userContext, setUserContext] =
    useState<UserRecommendationContext | null>(null);

  // Outfit Builder state
  const [selectedAssets, setSelectedAssets] = useState<Asset[]>([]);
  const [isDragOver, setIsDragOver] = useState(false);
  const [slotNotice, setSlotNotice] = useState<string | null>(null);

  // Prompt Compiler state (null = auto-synced to selectedAssets)
  const [customPrompt, setCustomPrompt] = useState<string | null>(null);
  const [copiedPrompt, setCopiedPrompt] = useState(false);

  // Save Outfit state
  const [outfitTitle, setOutfitTitle] = useState("");
  const [outfitNotes, setOutfitNotes] = useState("");
  const [savingOutfit, setSavingOutfit] = useState(false);
  const [savedOutfitId, setSavedOutfitId] = useState<string | null>(null);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [savedOutfits, setSavedOutfits] = useState<Outfit[]>([]);
  const [showSavedOutfits, setShowSavedOutfits] = useState(false);

  // AI Generation state
  const [provider, setProvider] = useState<AIProviderId>("gemini");
  const [model, setModel] = useState<string>(AI_PROVIDER_CATALOG[0].defaultModel);
  const [aspectRatio, setAspectRatio] = useState<string>("3:4");
  const [resolution, setResolution] = useState<"1K" | "2K" | "4K">("1K");
  const [generating, setGenerating] = useState(false);
  const [generationError, setGenerationError] = useState<string | null>(null);
  const [latestGeneration, setLatestGeneration] = useState<Generation | null>(null);
  const [recentGenerations, setRecentGenerations] = useState<Generation[]>([]);

  const selectedIds = useMemo(
    () => new Set(selectedAssets.map((a) => a.id)),
    [selectedAssets]
  );

  const compiledPrompt = useMemo(
    () => compileOutfitPrompt(selectedAssets),
    [selectedAssets]
  );
  const prompt = customPrompt ?? compiledPrompt;
  const promptDirty = customPrompt !== null;

  const recommendationSummary = useMemo(
    () =>
      scoreAssetsForRecommendations(assets, usageMap, selectedAssets, userContext),
    [assets, usageMap, selectedAssets, userContext]
  );

  const browseShelves = useMemo<BrowseShelfGroup[]>(() => {
    const groups = new Map<string, BrowseShelfGroup>();

    for (const asset of assets) {
      const meta = getAssetBrowseSection(asset);
      const existing = groups.get(meta.key);
      if (existing) {
        existing.assets.push(asset);
      } else {
        groups.set(meta.key, { meta, assets: [asset] });
      }
    }

    const result = Array.from(groups.values()).sort((a, b) => {
      if (a.meta.order !== b.meta.order) return a.meta.order - b.meta.order;
      return a.meta.title.localeCompare(b.meta.title);
    });

    if (sortBy === "recommended") {
      for (const shelf of result) {
        shelf.assets.sort((a, b) => {
          const scoreA =
            recommendationSummary.scoresById[a.id]?.totalScore ?? 0;
          const scoreB =
            recommendationSummary.scoresById[b.id]?.totalScore ?? 0;
          if (scoreB !== scoreA) return scoreB - scoreA;
          return 0;
        });
      }
    }

    return result;
  }, [assets, sortBy, recommendationSummary]);

  const recommendedRowAssets = useMemo(
    () => recommendationSummary.overallTopPicks.map((entry) => entry.asset),
    [recommendationSummary]
  );

  const activeDedicatedShelf = useMemo(() => {
    if (!activeShelf || activeShelf === "recommended") return null;
    return browseShelves.find((s) => s.meta.key === activeShelf) ?? null;
  }, [activeShelf, browseShelves]);

  const activeProviderInfo = useMemo(
    () => AI_PROVIDER_CATALOG.find((p) => p.id === provider) ?? AI_PROVIDER_CATALOG[0],
    [provider]
  );

  const refreshRecommendations = useCallback(async () => {
    try {
      const res = await fetch("/api/recommendations");
      if (res.ok) {
        const data = await res.json();
        if (data.usageMap) {
          setUsageMap(data.usageMap);
        }
        setUserContext(data.userContext ?? null);
      }
    } catch {
      // Non-fatal fallback to local attribute scoring
    }
  }, []);

  const trackAssetSelection = useCallback(
    (assetId: string, coIds: string[]) => {
      const pairKey = `${user?.id ?? "guest"}:${assetId}:${[...coIds].sort().join(",")}`;
      if (trackedSelectionPairs.has(pairKey)) return;
      trackedSelectionPairs.add(pairKey);

      void fetch("/api/recommendations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ assetId, selectedIds: coIds }),
      })
        .then(async (res) => {
          if (!res.ok) return;
          const data = await res.json();
          if (data.usageMap) {
            setUsageMap(data.usageMap);
          }
          if ("userContext" in data) {
            setUserContext(data.userContext ?? null);
          }
        })
        .catch(() => {
          // Non-fatal telemetry failure
        });
    },
    [user?.id]
  );

  const fetchAssets = useCallback(async () => {
    setLoadingAssets(true);
    setDbError(null);
    try {
      const params = new URLSearchParams();
      if (category) params.set("category", category);
      if (slotFilter) params.set("slot", slotFilter);
      if (styleFilter) params.set("style", styleFilter);
      if (materialFilter) params.set("material", materialFilter);
      if (vibeFilter) params.set("vibe", vibeFilter);
      if (search.trim()) {
        params.set("search", search.trim());
        params.set("mode", searchMode);
      }
      if (sortBy && sortBy !== "recommended") params.set("sort", sortBy);

      const res = await fetch(`/api/assets?${params.toString()}`);
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to load assets");
      }
      setAssets(data.assets ?? []);
      setSearchMeta(data.searchMeta ?? null);
      if (data.filters) {
        setFacets(data.filters);
      }
    } catch (err) {
      setDbError(err instanceof Error ? err.message : "Database error");
    } finally {
      setLoadingAssets(false);
    }
  }, [category, slotFilter, styleFilter, materialFilter, vibeFilter, search, searchMode, sortBy]);

  const fetchOutfitsAndGenerations = useCallback(async () => {
    try {
      const [outfitsRes, gensRes] = await Promise.all([
        fetch("/api/outfits"),
        fetch("/api/generate"),
      ]);
      if (outfitsRes.ok) {
        const outfitsData = await outfitsRes.json();
        setSavedOutfits(outfitsData.outfits ?? []);
      }
      if (gensRes.ok) {
        const gensData = await gensRes.json();
        const gens: Generation[] = gensData.generations ?? [];
        setRecentGenerations(gens);
        const firstCompleted = gens.find((g) => g.status === "completed" && g.image_url);
        if (firstCompleted) {
          setLatestGeneration((prev) => prev ?? firstCompleted);
        }
      }
    } catch {
      // Non-fatal on initial load if DB isn't migrated yet
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      void fetchAssets();
    }, 150);
    return () => clearTimeout(timer);
  }, [fetchAssets]);

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      fetch("/api/outfits"),
      fetch("/api/generate"),
      fetch("/api/recommendations"),
    ])
      .then(async ([outfitsRes, gensRes, recRes]) => {
        if (cancelled) return;
        if (outfitsRes.ok) {
          const outfitsData = await outfitsRes.json();
          if (!cancelled) setSavedOutfits(outfitsData.outfits ?? []);
        }
        if (gensRes.ok) {
          const gensData = await gensRes.json();
          const gens: Generation[] = gensData.generations ?? [];
          if (!cancelled) {
            setRecentGenerations(gens);
            const firstCompleted = gens.find(
              (g) => g.status === "completed" && g.image_url
            );
            if (firstCompleted) {
              setLatestGeneration((prev) => prev ?? firstCompleted);
            }
          }
        }
        if (recRes.ok) {
          const recData = await recRes.json();
          if (!cancelled) {
            if (recData.usageMap) {
              setUsageMap(recData.usageMap);
            }
            setUserContext(recData.userContext ?? null);
          }
        }
      })
      .catch(() => {
        // Non-fatal on initial load if DB isn't migrated yet
      });

    return () => {
      cancelled = true;
    };
  }, [user?.id, user?.updated_at]);

  const showTemporaryNotice = (msg: string) => {
    setSlotNotice(msg);
    setTimeout(() => {
      setSlotNotice((current) => (current === msg ? null : current));
    }, 3200);
  };

  const addAssetToBuilder = useCallback(
    (asset: Asset) => {
      setSavedOutfitId(null);
      setSaveMessage(null);

      if (!selectedAssets.some((item) => item.id === asset.id)) {
        trackAssetSelection(
          asset.id,
          selectedAssets.map((item) => item.id)
        );
      }

      setSelectedAssets((prev) => {
        // Already selected -> no-op
        if (prev.some((item) => item.id === asset.id)) {
          return prev;
        }

        const slotLower = asset.slot.toLowerCase();
        if (asset.category === "pose") {
          const existingPoseIndex = prev.findIndex(
            (item) => item.category === "pose"
          );
          if (existingPoseIndex !== -1) {
            const replaced = prev[existingPoseIndex];
            const updated = [...prev];
            updated[existingPoseIndex] = asset;
            showTemporaryNotice(
              `Replaced pose "${replaced.name}" with "${asset.name}"`
            );
            return updated;
          }
        }

        if (isSingleOccupancySlot(slotLower)) {
          const existingIndex = prev.findIndex(
            (item) => item.slot.toLowerCase() === slotLower
          );
          if (existingIndex !== -1) {
            const replaced = prev[existingIndex];
            const updated = [...prev];
            updated[existingIndex] = asset;
            showTemporaryNotice(
              `Replaced ${replaced.slot} "${replaced.name}" with "${asset.name}"`
            );
            return updated;
          }
        }

        return [...prev, asset];
      });
    },
    [selectedAssets, trackAssetSelection]
  );

  const removeAssetFromBuilder = useCallback((assetId: string) => {
    setSavedOutfitId(null);
    setSaveMessage(null);
    setSelectedAssets((prev) => prev.filter((item) => item.id !== assetId));
  }, []);

  const toggleAssetSelection = useCallback(
    (asset: Asset) => {
      if (selectedIds.has(asset.id)) {
        removeAssetFromBuilder(asset.id);
      } else {
        addAssetToBuilder(asset);
      }
    },
    [selectedIds, addAssetToBuilder, removeAssetFromBuilder]
  );

  const handleCardDragStart = (
    e: React.DragEvent<HTMLElement>,
    asset: Asset
  ) => {
    e.dataTransfer.setData("application/x-atelier-asset", JSON.stringify(asset));
    e.dataTransfer.setData("text/plain", asset.id);
    e.dataTransfer.effectAllowed = "copy";
  };

  const handleBuilderDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = "copy";
    if (!isDragOver) setIsDragOver(true);
  };

  const handleBuilderDragLeave = () => {
    setIsDragOver(false);
  };

  const handleBuilderDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragOver(false);

    const rawJson = e.dataTransfer.getData("application/x-atelier-asset");
    if (rawJson) {
      try {
        const parsed = JSON.parse(rawJson) as Asset;
        addAssetToBuilder(parsed);
        return;
      } catch {
        // fallback below
      }
    }

    const assetId = e.dataTransfer.getData("text/plain");
    if (assetId) {
      const match = assets.find((a) => a.id === assetId);
      if (match) addAssetToBuilder(match);
    }
  };

  const handleCopyPrompt = async () => {
    if (!prompt.trim()) return;
    await navigator.clipboard.writeText(prompt);
    setCopiedPrompt(true);
    setTimeout(() => setCopiedPrompt(false), 1800);
  };

  const handleResyncPrompt = () => {
    setCustomPrompt(null);
  };

  const handleSaveOutfit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      setSaveMessage("Sign in or create an account to save outfits.");
      return;
    }
    if (!outfitTitle.trim() || selectedAssets.length === 0) return;

    setSavingOutfit(true);
    setSaveMessage(null);
    try {
      const res = await fetch("/api/outfits", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: outfitTitle.trim(),
          compiled_prompt: prompt.trim(),
          notes: outfitNotes.trim() || null,
          assets: selectedAssets.map((asset, idx) => ({
            asset_id: asset.id,
            slot_used: asset.slot,
            z_index: idx,
          })),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to save outfit");
      }
      setSavedOutfitId(data.outfit.id);
      setSaveMessage(`Saved "${data.outfit.title}"`);
      void fetchOutfitsAndGenerations();
      void refreshRecommendations();
    } catch (err) {
      setSaveMessage(
        err instanceof Error ? err.message : "Could not save outfit"
      );
    } finally {
      setSavingOutfit(false);
    }
  };

  const loadOutfitIntoBuilder = (outfit: Outfit) => {
    const loadedAssets = (outfit.assets ?? [])
      .map((item) => item.asset)
      .filter((a): a is Asset => Boolean(a));
    setSelectedAssets(loadedAssets);
    setOutfitTitle(outfit.title);
    setOutfitNotes(outfit.notes ?? "");
    setSavedOutfitId(outfit.id);
    setCustomPrompt(outfit.compiled_prompt || null);
    setShowSavedOutfits(false);
  };

  const handleProviderChange = (nextProvider: AIProviderId) => {
    setProvider(nextProvider);
    const info = AI_PROVIDER_CATALOG.find((p) => p.id === nextProvider);
    if (info) {
      setModel(info.defaultModel);
    }
  };

  const handleGenerate = async () => {
    if (!user) {
      setGenerationError("Please sign in to run AI Studio Render.");
      return;
    }
    if (!prompt.trim()) {
      setGenerationError("Add assets or write a prompt before generating.");
      return;
    }

    setGenerating(true);
    setGenerationError(null);
    try {
      const res = await fetch("/api/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          provider,
          model,
          outfitId: savedOutfitId,
          prompt: prompt.trim(),
          referenceFiles: selectedAssets.map((a) => a.image_url),
          referenceAssetIds: selectedAssets.map((a) => a.id),
          settings: {
            aspectRatio,
            ...(provider === "replicate" ? { resolution } : {}),
          },
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Generation failed");
      }
      setLatestGeneration(data.generation);
      void fetchOutfitsAndGenerations();
      void refreshRecommendations();
    } catch (err) {
      setGenerationError(
        err instanceof Error ? err.message : "Generation failed"
      );
    } finally {
      setGenerating(false);
    }
  };

  const resetFilters = () => {
    setSearch("");
    setSearchMeta(null);
    setCategory("");
    setSlotFilter("");
    setStyleFilter("");
    setMaterialFilter("");
    setVibeFilter("");
    setSortBy("recommended");
    setActiveShelf(null);
  };

  const hasActiveFilters = Boolean(
    search || category || slotFilter || styleFilter || materialFilter || vibeFilter
  );

  return (
    <div className="mx-auto max-w-[1600px] px-4 py-6 sm:px-6 space-y-4">
      {!loadingAuth && needsAdminSetup && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs text-amber-950">
          <span>
            No users configured yet — set up your <strong>Main Admin</strong>{" "}
            account to unlock role-based access and personalized recommendations.
          </span>
          <Link
            href="/signup"
            className="rounded-lg bg-amber-900 px-3 py-1.5 font-medium text-white hover:bg-amber-800"
          >
            Claim Main Admin →
          </Link>
        </div>
      )}

      {dbError && (
        <div className="mb-6 flex flex-col gap-2 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="font-semibold">Database connection notice</p>
            <p className="text-xs text-amber-900 mt-0.5">{dbError}</p>
          </div>
          <button
            onClick={() => void fetchAssets()}
            className="inline-flex items-center gap-1.5 self-start rounded-lg bg-amber-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-amber-800"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Retry
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
        {/* LEFT COLUMN: Netflix-Style Category Shelves & Dedicated Category Listing */}
        <section className="min-w-0 lg:col-span-7 xl:col-span-8 space-y-4">
          <div className="rounded-2xl border border-stone-200 bg-white p-4 shadow-2xs space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h1 className="text-lg font-semibold tracking-tight text-stone-900">
                  Reference Asset Library
                </h1>
                <p className="text-xs text-stone-500">
                  Browse horizontal category rows, explore{" "}
                  <span className="font-medium text-stone-700">
                    Recommended
                  </span>{" "}
                  picks, or open a dedicated category listing.
                </p>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowSavedOutfits((v) => !v)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-stone-200 bg-stone-50 px-3 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-100"
                >
                  <FolderOpen className="h-3.5 w-3.5" />
                  Saved Outfits ({savedOutfits.length})
                </button>
                {canAccessAssetManager(user?.role) && (
                  <Link
                    href="/admin"
                    className="inline-flex items-center gap-1.5 rounded-lg bg-stone-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-stone-800"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Upload Assets
                  </Link>
                )}
              </div>
            </div>

            {showSavedOutfits && (
              <div className="rounded-xl border border-stone-200 bg-stone-50/80 p-3 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-wider text-stone-600">
                    Load a Saved Outfit
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowSavedOutfits(false)}
                    className="text-stone-400 hover:text-stone-700"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
                {savedOutfits.length === 0 ? (
                  <p className="text-xs text-stone-500 py-2">
                    {user
                      ? "No saved outfits yet. Assemble assets on the right and click Save Outfit."
                      : "Sign in to view and save your personal outfits."}
                  </p>
                ) : (
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {savedOutfits.map((outfit) => (
                      <button
                        key={outfit.id}
                        type="button"
                        onClick={() => loadOutfitIntoBuilder(outfit)}
                        className="flex items-center justify-between rounded-lg border border-stone-200 bg-white p-2.5 text-left hover:border-stone-400 transition-colors"
                      >
                        <span className="block min-w-0">
                          <span className="block truncate text-xs font-semibold text-stone-900">
                            {outfit.title}
                          </span>
                          <span className="block text-[11px] text-stone-500">
                            {outfit.assets?.length ?? 0} assets
                          </span>
                        </span>
                        <span className="text-[11px] font-medium text-stone-700">
                          Load →
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Category Tabs + Search + Sort */}
            <div className="flex flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setCategory("");
                      setSlotFilter("");
                      setActiveShelf(null);
                    }}
                    className={`rounded-full px-3 py-1 text-xs font-medium transition-colors ${
                      category === ""
                        ? "bg-stone-900 text-white"
                        : "bg-stone-100 text-stone-600 hover:bg-stone-200"
                    }`}
                  >
                    All
                  </button>
                  {ASSET_CATEGORIES.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => {
                        setCategory(cat);
                        setSlotFilter("");
                        setActiveShelf(null);
                      }}
                      className={`rounded-full px-3 py-1 text-xs font-medium capitalize transition-colors ${
                        category === cat
                          ? "bg-stone-900 text-white"
                          : "bg-stone-100 text-stone-600 hover:bg-stone-200"
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-2">
                  <label className="text-[11px] font-medium text-stone-500">
                    Sort
                  </label>
                  <select
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value)}
                    className="rounded-lg border border-stone-200 bg-stone-50 px-2.5 py-1.5 text-xs text-stone-800 focus:border-stone-400 focus:outline-none"
                  >
                    {SORT_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Search & Attribute Filters */}
              <div className="space-y-2.5">
                <div className="relative w-full">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-stone-400" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search"
                    className="h-9 w-full rounded-lg border border-stone-200 bg-stone-50 pl-8 pr-8 text-xs text-stone-900 placeholder:text-stone-400 focus:border-stone-400 focus:bg-white focus:outline-none"
                  />
                  {search && (
                    <button
                      type="button"
                      aria-label="Clear search"
                      onClick={() => {
                        setSearch("");
                        setSearchMeta(null);
                      }}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-700"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div
                    className="inline-flex h-8 shrink-0 items-center rounded-lg border border-stone-200 bg-stone-100 p-0.5 text-[11px] font-medium"
                    role="group"
                    aria-label="Search engine mode"
                  >
                    {SEMANTIC_SEARCH_MODES.map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setSearchMode(m)}
                        className={`inline-flex h-full items-center rounded-md px-2.5 capitalize transition-colors ${
                          searchMode === m
                            ? "bg-white text-stone-900 shadow-2xs"
                            : "text-stone-600 hover:text-stone-900"
                        }`}
                      >
                        {m === "hybrid"
                          ? "Hybrid AI"
                          : m === "semantic"
                            ? "Vector"
                            : "Exact"}
                      </button>
                    ))}
                  </div>

                  <div className="grid min-w-0 flex-1 grid-cols-2 gap-2 sm:grid-cols-4">
                    <select
                      value={slotFilter}
                      onChange={(e) => {
                        setSlotFilter(e.target.value);
                        setActiveShelf(null);
                      }}
                      className="h-8 w-full rounded-lg border border-stone-200 bg-stone-50 px-2.5 text-xs capitalize text-stone-800 focus:border-stone-400 focus:outline-none"
                    >
                      <option value="">All Slots</option>
                      {Array.from(
                        new Set([
                          ...(category
                            ? CATEGORY_DEFAULT_SLOTS[category as AssetCategory] ?? []
                            : ALL_SLOTS),
                          ...facets.slots,
                        ])
                      ).map((s) => (
                        <option key={s} value={s}>
                          Slot: {s}
                        </option>
                      ))}
                    </select>

                    <select
                      value={styleFilter}
                      onChange={(e) => setStyleFilter(e.target.value)}
                      className="h-8 w-full rounded-lg border border-stone-200 bg-stone-50 px-2.5 text-xs text-stone-800 focus:border-stone-400 focus:outline-none"
                    >
                      <option value="">All Styles</option>
                      {facets.styles.map((s) => (
                        <option key={s} value={s}>
                          Style: {s}
                        </option>
                      ))}
                    </select>

                    <select
                      value={materialFilter}
                      onChange={(e) => setMaterialFilter(e.target.value)}
                      className="h-8 w-full rounded-lg border border-stone-200 bg-stone-50 px-2.5 text-xs text-stone-800 focus:border-stone-400 focus:outline-none"
                    >
                      <option value="">All Materials</option>
                      {facets.materials.map((m) => (
                        <option key={m} value={m}>
                          Material: {m}
                        </option>
                      ))}
                    </select>

                    <select
                      value={vibeFilter}
                      onChange={(e) => setVibeFilter(e.target.value)}
                      className="h-8 w-full rounded-lg border border-stone-200 bg-stone-50 px-2.5 text-xs text-stone-800 focus:border-stone-400 focus:outline-none"
                    >
                      <option value="">All Vibes</option>
                      {facets.vibes.map((v) => (
                        <option key={v} value={v}>
                          Vibe: {v}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              {/* Dedicated Category Shelf Navigator */}
              {browseShelves.length > 0 && (
                <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-thin-horizontal">
                  <button
                    type="button"
                    onClick={() => {
                      setActiveShelf(null);
                      setSlotFilter("");
                    }}
                    className={`shrink-0 rounded-lg border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                      activeShelf === null && !slotFilter
                        ? "border-stone-900 bg-stone-900 text-white"
                        : "border-stone-200 bg-stone-50 text-stone-700 hover:bg-stone-100"
                    }`}
                  >
                    All Shelves
                  </button>

                  {recommendedRowAssets.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setSlotFilter("");
                        setActiveShelf("recommended");
                      }}
                      className={`inline-flex shrink-0 items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                        activeShelf === "recommended"
                          ? "border-amber-700 bg-amber-900 text-amber-50"
                          : "border-amber-200 bg-amber-50 text-amber-900 hover:bg-amber-100"
                      }`}
                    >
                      <Sparkles className="h-3 w-3" />
                      Recommended ({recommendedRowAssets.length})
                    </button>
                  )}

                  {browseShelves.map((shelf) => (
                    <button
                      key={shelf.meta.key}
                      type="button"
                      onClick={() => {
                        setSlotFilter("");
                        setActiveShelf(shelf.meta.key);
                      }}
                      className={`shrink-0 rounded-lg border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                        activeShelf === shelf.meta.key
                          ? "border-stone-900 bg-stone-900 text-white"
                          : "border-stone-200 bg-white text-stone-700 hover:bg-stone-100"
                      }`}
                    >
                      {shelf.meta.title} · {shelf.assets.length}
                    </button>
                  ))}
                </div>
              )}

              {hasActiveFilters && (
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-stone-500">
                  <div className="flex flex-wrap items-center gap-2">
                    <span>Showing {assets.length} matching assets</span>
                    {search.trim() && searchMeta && (
                      <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-medium text-emerald-800">
                        <Database className="h-2.5 w-2.5" />
                        {searchMeta.backend === "pgvector"
                          ? "pgvector HNSW"
                          : searchMeta.backend === "pg-array"
                            ? "PG Cosine Vector"
                            : "SQL Exact"}{" "}
                        · {searchMeta.latencyMs}ms
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={resetFilters}
                    className="inline-flex items-center gap-1 font-medium text-stone-700 hover:text-stone-900"
                  >
                    <RotateCcw className="h-3 w-3" />
                    Reset filters
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Netflix-Style Browse Rows OR Dedicated Category Listing */}
          {loadingAssets ? (
            <div className="flex h-64 items-center justify-center rounded-2xl border border-stone-200 bg-white">
              <div className="flex items-center gap-2 text-sm text-stone-500">
                <Loader2 className="h-4 w-4 animate-spin" />
                Loading asset library...
              </div>
            </div>
          ) : assets.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-stone-300 bg-white px-6 py-16 text-center">
              <ImageIcon className="h-10 w-10 text-stone-300 mb-3" />
              <p className="text-sm font-medium text-stone-800">
                No assets found
              </p>
              <p className="mt-1 max-w-sm text-xs text-stone-500">
                {hasActiveFilters
                  ? "Try clearing your active search or metadata filters."
                  : "Upload garments, accessories, pose references, backgrounds, props, or ZIP batches in the Asset Manager."}
              </p>
              <div className="mt-4 flex gap-2">
                {hasActiveFilters && (
                  <button
                    type="button"
                    onClick={resetFilters}
                    className="rounded-lg border border-stone-200 px-3 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-50"
                  >
                    Clear Filters
                  </button>
                )}
                <Link
                  href="/admin"
                  className="rounded-lg bg-stone-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-stone-800"
                >
                  Go to Asset Manager
                </Link>
              </div>
            </div>
          ) : search.trim() && activeShelf === null && !slotFilter ? (
            /* SEMANTIC SEARCH RESULTS: Relevance-Ranked Cross-Category Grid */
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-stone-200 bg-white p-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Sparkles className="h-4 w-4 text-emerald-700" />
                    <h2 className="text-base font-semibold text-stone-900">
                      Semantic Search Results ({assets.length})
                    </h2>
                    {searchMeta && (
                      <span className="rounded-full bg-stone-100 px-2 py-0.5 text-[10px] font-medium text-stone-700">
                        {searchMeta.embeddingModel} ·{" "}
                        {searchMeta.backend === "pgvector"
                          ? "pgvector"
                          : searchMeta.backend === "pg-array"
                            ? "PostgreSQL Vector Array"
                            : "Exact SQL"}
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-stone-500">
                    Ranked by{" "}
                    {searchMode === "semantic"
                      ? "pure neural vector similarity"
                      : searchMode === "hybrid"
                        ? "hybrid semantic vector similarity + attribute match"
                        : "exact substring match"}{" "}
                    for &ldquo;{search.trim()}&rdquo;
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
                {assets.map((asset) => {
                  const score = recommendationSummary.scoresById[asset.id];
                  return (
                    <AssetBrowseCard
                      key={asset.id}
                      asset={asset}
                      variant="grid"
                      isAdded={selectedIds.has(asset.id)}
                      recommendation={score}
                      showMatchBadge={searchMode !== "keyword"}
                      onToggle={toggleAssetSelection}
                      onDragStart={handleCardDragStart}
                    />
                  );
                })}
              </div>
            </div>
          ) : activeShelf === "recommended" ? (
            /* DEDICATED LISTING: Recommended Assets */
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-gradient-to-r from-amber-50/80 to-white p-4">
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setActiveShelf(null)}
                    className="inline-flex items-center gap-1 rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-50"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    All Shelves
                  </button>
                  <div>
                    <div className="flex items-center gap-2">
                      <TrendingUp className="h-4 w-4 text-amber-700" />
                      <h2 className="text-base font-semibold text-stone-900">
                        Recommended for Your Look ({recommendedRowAssets.length})
                      </h2>
                    </div>
                    <p className="text-[11px] text-stone-500">
                      Ranked per category by historical usage, co-selection frequency, and compatibility with your current selection.
                    </p>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
                {recommendedRowAssets.map((asset) => {
                  const score = recommendationSummary.scoresById[asset.id];
                  return (
                    <AssetBrowseCard
                      key={asset.id}
                      asset={asset}
                      variant="grid"
                      isAdded={selectedIds.has(asset.id)}
                      recommendation={score}
                      showRecommendationBadge
                      onToggle={toggleAssetSelection}
                      onDragStart={handleCardDragStart}
                    />
                  );
                })}
              </div>
            </div>
          ) : activeDedicatedShelf || slotFilter ? (
            /* DEDICATED LISTING: Single Category / Slot Grid + Per-Category Top Picks */
            (() => {
              const dedicatedAssets = activeDedicatedShelf
                ? activeDedicatedShelf.assets
                : assets;
              const dedicatedTitle = activeDedicatedShelf
                ? activeDedicatedShelf.meta.title
                : `Slot: ${slotFilter}`;
              const dedicatedKey = activeDedicatedShelf?.meta.key;
              const topPicksInCategory = dedicatedKey
                ? (
                    recommendationSummary.topPicksBySection[dedicatedKey] ?? []
                  ).slice(0, 4)
                : [];

              return (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-stone-200 bg-white p-4">
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => {
                          setActiveShelf(null);
                          setSlotFilter("");
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-stone-200 bg-stone-50 px-2.5 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-100"
                      >
                        <ArrowLeft className="h-3.5 w-3.5" />
                        All Shelves
                      </button>
                      <div>
                        <h2 className="text-base font-semibold text-stone-900">
                          <span className="capitalize">{dedicatedTitle}</span>{" "}
                          <span className="text-xs font-normal text-stone-500">
                            ({dedicatedAssets.length}{" "}
                            {dedicatedAssets.length === 1 ? "asset" : "assets"})
                          </span>
                        </h2>
                        <p className="text-[11px] text-stone-500">
                          Dedicated listing · Most used and best-matched{" "}
                          {dedicatedTitle.toLowerCase()} ranked first
                        </p>
                      </div>
                    </div>
                  </div>

                  {topPicksInCategory.length > 0 && (
                    <div className="rounded-2xl border border-amber-200/80 bg-amber-50/40 p-4 space-y-2.5">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-1.5">
                          <Sparkles className="h-3.5 w-3.5 text-amber-700" />
                          <h3 className="text-xs font-semibold text-stone-900">
                            Recommended in {dedicatedTitle}
                          </h3>
                        </div>
                        <span className="text-[11px] text-stone-500">
                          Most used &amp; likely next
                        </span>
                      </div>

                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        {topPicksInCategory.map((entry) => {
                          const isAdded = selectedIds.has(entry.asset.id);
                          return (
                            <div
                              key={entry.asset.id}
                              className={`flex items-center gap-2.5 rounded-xl border bg-white p-2 transition-colors ${
                                isAdded
                                  ? "border-stone-900"
                                  : "border-stone-200 hover:border-stone-300"
                              }`}
                            >
                              <div className="h-12 w-10 shrink-0 overflow-hidden rounded-lg border border-stone-200 bg-studio-checker">
                                <img
                                  src={entry.asset.image_url}
                                  alt={entry.asset.name}
                                  className="h-full w-full object-contain p-0.5"
                                />
                              </div>
                              <div className="min-w-0 flex-1">
                                <p className="truncate text-xs font-semibold text-stone-900">
                                  {entry.asset.name}
                                </p>
                                <p className="truncate text-[10px] font-medium text-amber-800">
                                  {entry.score.reason}
                                </p>
                              </div>
                              <button
                                type="button"
                                onClick={() => toggleAssetSelection(entry.asset)}
                                className={`shrink-0 rounded-lg px-2.5 py-1 text-[11px] font-medium ${
                                  isAdded
                                    ? "bg-stone-900 text-white"
                                    : "border border-stone-200 bg-stone-50 text-stone-800 hover:bg-stone-100"
                                }`}
                              >
                                {isAdded ? "Added" : "+ Add"}
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
                    {dedicatedAssets.map((asset) => {
                      const score = recommendationSummary.scoresById[asset.id];
                      return (
                        <AssetBrowseCard
                          key={asset.id}
                          asset={asset}
                          variant="grid"
                          isAdded={selectedIds.has(asset.id)}
                          recommendation={score}
                          showRecommendationBadge={
                            Boolean(score?.isTopPickInSection) ||
                            Boolean(score && score.usageCount > 0)
                          }
                          onToggle={toggleAssetSelection}
                          onDragStart={handleCardDragStart}
                        />
                      );
                    })}
                  </div>
                </div>
              );
            })()
          ) : (
            /* NETFLIX BROWSE VIEW: Recommended Hero Row + Horizontal Category Shelves */
            <div className="space-y-4">
              {recommendedRowAssets.length > 0 && (
                <AssetCarouselShelf
                  shelfId="recommended"
                  title={
                    selectedAssets.length > 0
                      ? user
                        ? `Recommended Next for ${user.name}`
                        : "Recommended Next for Your Look"
                      : user
                        ? `Recommended for ${user.name}`
                        : "Recommended Across Categories"
                  }
                  subtitle={
                    selectedAssets.length > 0
                      ? user
                        ? "Tailored to your interests, personal usage & active builder selection"
                        : "Top picks per category tailored to your active selection & usage history"
                      : user
                        ? "Personalized from your style interests, personal usage & studio popularity"
                        : "Most used & highest-affinity starter pieces across each category"
                  }
                  count={recommendedRowAssets.length}
                  accent="recommended"
                  assets={recommendedRowAssets}
                  scoresById={recommendationSummary.scoresById}
                  selectedIds={selectedIds}
                  showAllRecommendationBadges
                  onToggleAsset={toggleAssetSelection}
                  onDragStart={handleCardDragStart}
                  onViewAll={() => setActiveShelf("recommended")}
                />
              )}

              {browseShelves.map((shelf) => {
                const topEntry =
                  recommendationSummary.topPicksBySection[shelf.meta.key]?.[0];
                const shelfSubtitle = topEntry
                  ? `Top pick: ${topEntry.asset.name} (${topEntry.score.reason})`
                  : undefined;

                return (
                  <AssetCarouselShelf
                    key={shelf.meta.key}
                    shelfId={shelf.meta.key}
                    title={shelf.meta.title}
                    subtitle={shelfSubtitle}
                    count={shelf.assets.length}
                    assets={shelf.assets}
                    scoresById={recommendationSummary.scoresById}
                    selectedIds={selectedIds}
                    onToggleAsset={toggleAssetSelection}
                    onDragStart={handleCardDragStart}
                    onViewAll={() => setActiveShelf(shelf.meta.key)}
                  />
                );
              })}
            </div>
          )}
        </section>

        {/* RIGHT COLUMN: Sticky, Independently Scrollable Outfit Builder + Prompt Compiler + AI Studio */}
        <aside className="lg:col-span-5 xl:col-span-4 lg:sticky lg:top-[4.75rem] lg:max-h-[calc(100vh-5.5rem)] lg:overflow-y-auto lg:overscroll-contain lg:pr-1 space-y-4">
          {/* Outfit Builder Dropzone */}
          <div
            onDragOver={handleBuilderDragOver}
            onDragLeave={handleBuilderDragLeave}
            onDrop={handleBuilderDrop}
            className={`rounded-2xl border bg-white p-4 shadow-2xs transition-all ${
              isDragOver
                ? "border-stone-900 ring-2 ring-stone-900/20 bg-stone-50"
                : "border-stone-200"
            }`}
          >
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <Layers className="h-4 w-4 text-stone-700" />
                <h2 className="text-sm font-semibold text-stone-900">
                  Outfit &amp; Scene Builder
                </h2>
                <span className="rounded-full bg-stone-100 px-2 py-0.5 text-[11px] font-medium text-stone-700">
                  {selectedAssets.length}
                </span>
              </div>

              {selectedAssets.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedAssets([]);
                    setSavedOutfitId(null);
                    setSaveMessage(null);
                  }}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-stone-500 hover:text-red-600"
                >
                  <Trash2 className="h-3 w-3" />
                  Clear
                </button>
              )}
            </div>

            {slotNotice && (
              <div className="mb-3 rounded-lg border border-stone-200 bg-stone-100 px-3 py-1.5 text-[11px] text-stone-700">
                {slotNotice}
              </div>
            )}

            {selectedAssets.length === 0 ? (
              <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-stone-300 bg-stone-50/70 px-4 py-8 text-center">
                <p className="text-xs font-medium text-stone-700">
                  Drop assets here or click &ldquo;+ Add&rdquo;
                </p>
                <p className="mt-1 text-[11px] text-stone-500">
                  Single slots (top, skirt, dress, shoes, pose, background) auto-replace.
                  Multi slots (bag, jewelry, prop, table, chair) stack.
                </p>
              </div>
            ) : (
              <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                {selectedAssets.map((asset) => {
                  const isPose = asset.category === "pose";
                  const display = getAssetDisplayInfo(asset);

                  return (
                  <div
                    key={asset.id}
                    className="flex items-center gap-3 rounded-xl border border-stone-200 bg-stone-50/60 p-2"
                  >
                    <div className="h-12 w-12 shrink-0 overflow-hidden rounded-lg border border-stone-200 bg-studio-checker">
                      <img
                        src={asset.image_url}
                        alt={asset.name}
                        className="h-full w-full object-contain p-1"
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="rounded bg-stone-900 px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wider text-white">
                          {asset.slot}
                        </span>
                        <span className="text-[10px] text-stone-400">
                          {isSingleOccupancySlot(asset.slot) || isPose
                            ? "Single"
                            : "Multi"}
                        </span>
                      </div>
                      <p className="truncate text-xs font-medium text-stone-900 mt-0.5">
                        {asset.name}
                      </p>
                      <p className="truncate text-[11px] text-stone-500">
                        {display.summaryLine}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => removeAssetFromBuilder(asset.id)}
                      className="rounded-lg p-1.5 text-stone-400 hover:bg-stone-200/60 hover:text-stone-800"
                      title="Remove from outfit"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Save Outfit Form */}
            <form onSubmit={handleSaveOutfit} className="mt-4 pt-3 border-t border-stone-100 space-y-2">
              <div className="flex gap-2">
                <input
                  type="text"
                  value={outfitTitle}
                  onChange={(e) => setOutfitTitle(e.target.value)}
                  placeholder="Outfit / scene title..."
                  className="flex-1 rounded-lg border border-stone-200 bg-stone-50 px-2.5 py-1.5 text-xs text-stone-900 placeholder:text-stone-400 focus:border-stone-400 focus:bg-white focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={
                    savingOutfit ||
                    !outfitTitle.trim() ||
                    selectedAssets.length === 0
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg bg-stone-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-stone-800 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  {savingOutfit ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Save className="h-3.5 w-3.5" />
                  )}
                  Save
                </button>
              </div>
              {saveMessage && (
                <p className="text-[11px] text-emerald-700 font-medium">
                  {saveMessage}{" "}
                  {!user && (
                    <Link href="/login" className="underline text-stone-900">
                      Sign in →
                    </Link>
                  )}
                </p>
              )}
            </form>
          </div>

          {/* Live Prompt Compiler */}
          <div className="rounded-2xl border border-stone-200 bg-white p-4 shadow-2xs space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5">
                <Sparkles className="h-4 w-4 text-stone-700" />
                <h2 className="text-sm font-semibold text-stone-900">
                  Live Prompt Compiler
                </h2>
              </div>

              <div className="flex items-center gap-1.5">
                {promptDirty && (
                  <button
                    type="button"
                    onClick={handleResyncPrompt}
                    className="inline-flex items-center gap-1 rounded-md border border-stone-200 px-2 py-1 text-[11px] font-medium text-stone-600 hover:bg-stone-100"
                    title="Recompile prompt from selected assets"
                  >
                    <RefreshCw className="h-3 w-3" />
                    Sync
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => void handleCopyPrompt()}
                  disabled={!prompt.trim()}
                  className="inline-flex items-center gap-1 rounded-md border border-stone-200 bg-stone-50 px-2.5 py-1 text-[11px] font-medium text-stone-700 hover:bg-stone-100 disabled:opacity-40"
                >
                  {copiedPrompt ? (
                    <>
                      <Check className="h-3 w-3 text-emerald-600" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="h-3 w-3" />
                      Copy
                    </>
                  )}
                </button>
              </div>
            </div>

            <textarea
              rows={4}
              value={prompt}
              onChange={(e) => {
                setCustomPrompt(e.target.value);
              }}
              placeholder="Select assets to auto-compile a studio photography prompt, or type your own..."
              className="w-full rounded-xl border border-stone-200 bg-stone-50 p-2.5 text-xs leading-relaxed text-stone-900 placeholder:text-stone-400 focus:border-stone-400 focus:bg-white focus:outline-none"
            />
          </div>

          {/* Vendor-Agnostic AI Generation Panel */}
          <div className="rounded-2xl border border-stone-200 bg-white p-4 shadow-2xs space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5">
                <Wand2 className="h-4 w-4 text-stone-700" />
                <h2 className="text-sm font-semibold text-stone-900">
                  AI Studio Render
                </h2>
              </div>
              <span className="text-[11px] text-stone-400">
                {selectedAssets.length} ref images
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[11px] font-medium text-stone-600 mb-1">
                  Provider
                </label>
                <select
                  value={provider}
                  onChange={(e) =>
                    handleProviderChange(e.target.value as AIProviderId)
                  }
                  className="w-full rounded-lg border border-stone-200 bg-stone-50 px-2.5 py-1.5 text-xs text-stone-900 focus:border-stone-400 focus:outline-none"
                >
                  {AI_PROVIDER_CATALOG.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-stone-600 mb-1">
                  Model
                </label>
                <select
                  value={model}
                  onChange={(e) => setModel(e.target.value)}
                  className="w-full rounded-lg border border-stone-200 bg-stone-50 px-2.5 py-1.5 text-xs text-stone-900 focus:border-stone-400 focus:outline-none"
                >
                  {activeProviderInfo.models.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <label className="text-[11px] font-medium text-stone-600">
                  Aspect
                </label>
                <select
                  value={aspectRatio}
                  onChange={(e) => setAspectRatio(e.target.value)}
                  className="rounded-lg border border-stone-200 bg-stone-50 px-2 py-1 text-xs text-stone-800 focus:border-stone-400 focus:outline-none"
                >
                  <option value="3:4">3:4 Portrait</option>
                  <option value="1:1">1:1 Square</option>
                  <option value="4:5">4:5 Editorial</option>
                  <option value="16:9">16:9 Wide</option>
                </select>
              </div>

              {provider === "replicate" && (
                <div className="flex items-center gap-2">
                  <label className="text-[11px] font-medium text-stone-600">
                    Resolution
                  </label>
                  <select
                    value={resolution}
                    onChange={(e) =>
                      setResolution(e.target.value as "1K" | "2K" | "4K")
                    }
                    className="rounded-lg border border-stone-200 bg-stone-50 px-2 py-1 text-xs text-stone-800 focus:border-stone-400 focus:outline-none"
                  >
                    <option value="1K">1K</option>
                    <option value="2K">2K</option>
                    <option value="4K">4K</option>
                  </select>
                </div>
              )}

              <button
                type="button"
                onClick={() => void handleGenerate()}
                disabled={generating || !prompt.trim()}
                className="inline-flex min-w-[150px] flex-1 items-center justify-center gap-1.5 rounded-lg bg-stone-900 px-3 py-2 text-xs font-medium text-white hover:bg-stone-800 disabled:cursor-not-allowed disabled:opacity-40"
              >
                {generating ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Generating...
                  </>
                ) : (
                  <>
                    <Wand2 className="h-3.5 w-3.5" />
                    Generate Composite
                  </>
                )}
              </button>
            </div>

            {generationError && (
              <div className="rounded-lg border border-red-200 bg-red-50 p-2.5 text-xs text-red-800">
                {generationError}{" "}
                {!user && (
                  <Link href="/login" className="font-semibold underline">
                    Sign in →
                  </Link>
                )}
              </div>
            )}

            {latestGeneration?.image_url && (
              <div className="space-y-2 pt-2 border-t border-stone-100">
                <div className="flex items-center justify-between text-[11px] text-stone-500">
                  <span>
                    {latestGeneration.provider} · {latestGeneration.model}
                  </span>
                  <a
                    href={latestGeneration.image_url}
                    download={latestGeneration.file_key || "atelier-render.png"}
                    className="inline-flex items-center gap-1 font-medium text-stone-800 hover:underline"
                  >
                    <Download className="h-3 w-3" />
                    Download PNG
                  </a>
                </div>
                <div className="overflow-hidden rounded-xl border border-stone-200 bg-stone-100">
                  <img
                    src={latestGeneration.image_url}
                    alt="Generated outfit composite"
                    className="w-full max-h-96 object-contain"
                  />
                </div>
              </div>
            )}

            {recentGenerations.filter((g) => g.status === "completed" && g.image_url).length > 1 && (
              <div className="pt-2 border-t border-stone-100">
                <p className="text-[11px] font-medium text-stone-500 mb-1.5">
                  Recent Renders
                </p>
                <div className="flex gap-2 overflow-x-auto pb-1">
                  {recentGenerations
                    .filter((g) => g.status === "completed" && g.image_url)
                    .slice(0, 8)
                    .map((gen) => (
                      <button
                        key={gen.id}
                        type="button"
                        onClick={() => setLatestGeneration(gen)}
                        className={`h-14 w-12 shrink-0 overflow-hidden rounded-lg border transition-all ${
                          latestGeneration?.id === gen.id
                            ? "border-stone-900 ring-1 ring-stone-900"
                            : "border-stone-200 hover:border-stone-400"
                        }`}
                      >
                        <img
                          src={gen.image_url!}
                          alt={gen.provider}
                          className="h-full w-full object-cover"
                        />
                      </button>
                    ))}
                </div>
              </div>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
