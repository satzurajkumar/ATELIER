import type {
  Asset,
  AssetCategory,
  LearnedInterestProfile,
  UserInterestPreferences,
} from "./types";

export interface BrowseSectionMeta {
  key: string;
  title: string;
  singular: string;
  order: number;
  category: AssetCategory;
}

export interface AssetUsageStats {
  usageCount: number;
  outfitCount: number;
  generationCount: number;
  selectionCount: number;
  weightedUsage: number;
  lastUsedAt: string | null;
  recencyBoost?: number;
  coCounts: Record<string, number>;
}

export interface UserRecommendationContext {
  userId: string;
  userName?: string;
  preferences: UserInterestPreferences;
  personalUsageMap: Record<string, AssetUsageStats>;
  learnedInterests: LearnedInterestProfile;
}

export interface AssetRecommendationScore {
  assetId: string;
  sectionKey: string;
  sectionTitle: string;
  totalScore: number;
  usageScore: number;
  personalUsageScore: number;
  interestScore: number;
  coOccurrenceScore: number;
  likelihoodScore: number;
  usageCount: number;
  personalUsageCount: number;
  coCount: number;
  reason: string;
  isTopPickInSection: boolean;
}

export interface ScoredAsset {
  asset: Asset;
  section: BrowseSectionMeta;
  score: AssetRecommendationScore;
}

export interface RecommendationSummary {
  scoresById: Record<string, AssetRecommendationScore>;
  topPicksBySection: Record<string, ScoredAsset[]>;
  overallTopPicks: ScoredAsset[];
}

const SECTION_CATALOG: Record<
  string,
  Omit<BrowseSectionMeta, "category"> & { category?: AssetCategory }
> = {
  "full outfit": {
    key: "full outfit",
    title: "Full Outfit Sets",
    singular: "Outfit Set",
    order: 1,
    category: "apparel",
  },
  "outfit set": {
    key: "full outfit",
    title: "Full Outfit Sets",
    singular: "Outfit Set",
    order: 1,
    category: "apparel",
  },
  dress: {
    key: "dress",
    title: "Dresses",
    singular: "Dress",
    order: 2,
    category: "apparel",
  },
  top: {
    key: "top",
    title: "Tops",
    singular: "Top",
    order: 3,
    category: "apparel",
  },
  skirt: {
    key: "skirt",
    title: "Skirts",
    singular: "Skirt",
    order: 4,
    category: "apparel",
  },
  pants: {
    key: "pants",
    title: "Pants & Trousers",
    singular: "Pants",
    order: 5,
    category: "apparel",
  },
  shorts: {
    key: "shorts",
    title: "Shorts",
    singular: "Shorts",
    order: 6,
    category: "apparel",
  },
  outerwear: {
    key: "outerwear",
    title: "Outerwear",
    singular: "Outerwear",
    order: 7,
    category: "apparel",
  },
  bodysuit: {
    key: "bodysuit",
    title: "Bodysuits",
    singular: "Bodysuit",
    order: 8,
    category: "apparel",
  },
  "inner wear": {
    key: "inner wear",
    title: "Inner Wear",
    singular: "Inner Wear",
    order: 9,
    category: "apparel",
  },
  swimsuit: {
    key: "swimsuit",
    title: "Swimwear",
    singular: "Swimsuit",
    order: 10,
    category: "apparel",
  },
  lingerie: {
    key: "lingerie",
    title: "Lingerie",
    singular: "Lingerie",
    order: 11,
    category: "apparel",
  },
  shoes: {
    key: "shoes",
    title: "Shoes",
    singular: "Shoes",
    order: 12,
    category: "apparel",
  },
  bag: {
    key: "bag",
    title: "Bags",
    singular: "Bag",
    order: 13,
    category: "accessory",
  },
  jewelry: {
    key: "jewelry",
    title: "Jewelry",
    singular: "Jewelry",
    order: 14,
    category: "accessory",
  },
  hat: {
    key: "hat",
    title: "Hats & Headwear",
    singular: "Hat",
    order: 15,
    category: "accessory",
  },
  eyewear: {
    key: "eyewear",
    title: "Eyewear",
    singular: "Eyewear",
    order: 16,
    category: "accessory",
  },
  scarf: {
    key: "scarf",
    title: "Scarves",
    singular: "Scarf",
    order: 17,
    category: "accessory",
  },
  belt: {
    key: "belt",
    title: "Belts",
    singular: "Belt",
    order: 18,
    category: "accessory",
  },
  socks: {
    key: "socks",
    title: "Socks & Hosiery",
    singular: "Socks",
    order: 19,
    category: "accessory",
  },
  accessory: {
    key: "accessory",
    title: "Accessories",
    singular: "Accessory",
    order: 20,
    category: "accessory",
  },
  pose: {
    key: "pose",
    title: "Poses",
    singular: "Pose",
    order: 21,
    category: "pose",
  },
  prop: {
    key: "prop",
    title: "Props & Staging",
    singular: "Prop",
    order: 22,
    category: "prop",
  },
  background: {
    key: "background",
    title: "Backgrounds",
    singular: "Background",
    order: 23,
    category: "background",
  },
};

function toTitleLabel(raw: string): string {
  return raw
    .replace(/[-_]+/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

/**
 * Resolves the dedicated browse category shelf for an asset (e.g., Dresses, Tops,
 * Shoes, Bags, Poses, Props & Staging, Backgrounds).
 */
export function getAssetBrowseSection(asset: Asset): BrowseSectionMeta {
  if (asset.category === "pose") {
    return SECTION_CATALOG.pose as BrowseSectionMeta;
  }
  if (asset.category === "background") {
    return SECTION_CATALOG.background as BrowseSectionMeta;
  }
  if (asset.category === "prop") {
    return SECTION_CATALOG.prop as BrowseSectionMeta;
  }

  const normalizedSlot = asset.slot.trim().toLowerCase();
  const known = SECTION_CATALOG[normalizedSlot];
  if (known) {
    return {
      key: known.key,
      title: known.title,
      singular: known.singular,
      order: known.order,
      category: known.category ?? asset.category,
    };
  }

  const label = toTitleLabel(normalizedSlot || asset.category);
  const plural =
    label.endsWith("s") || label.endsWith("wear") ? label : `${label}s`;

  return {
    key: normalizedSlot || asset.category,
    title: plural,
    singular: label,
    order: 80,
    category: asset.category,
  };
}

const TOKEN_STOPWORDS = new Set([
  "and",
  "with",
  "the",
  "for",
  "look",
  "wear",
  "fashion",
  "style",
  "mini",
  "fit",
  "matte",
]);

const NEUTRAL_COLOR_TOKENS = new Set([
  "black",
  "obsidian",
  "jet",
  "noir",
  "white",
  "ivory",
  "cream",
  "beige",
  "nude",
  "taupe",
  "tan",
  "gold",
  "silver",
  "metallic",
  "charcoal",
  "grey",
  "gray",
]);

function tokenizeText(input: string | null | undefined): Set<string> {
  const out = new Set<string>();
  if (!input) return out;
  const cleaned = input
    .toLowerCase()
    .replace(/[•·|/()[\]:]+/g, " ")
    .replace(/[,;&]+/g, " ");
  for (const part of cleaned.split(/[\s-]+/)) {
    const trimmed = part.trim();
    if (trimmed.length >= 3 && !TOKEN_STOPWORDS.has(trimmed)) {
      out.add(trimmed);
    }
  }
  return out;
}

interface ExtractedAssetTokens {
  vibe: Set<string>;
  style: Set<string>;
  material: Set<string>;
  color: Set<string>;
  tags: Set<string>;
  richnessCount: number;
}

function extractAssetTokens(asset: Asset): ExtractedAssetTokens {
  const vibe = tokenizeText(asset.vibe);
  const style = tokenizeText(asset.style);
  const material = tokenizeText(asset.material);
  const color = tokenizeText(asset.color_name);
  const tags = new Set<string>();
  for (const rawTag of asset.tags ?? []) {
    for (const tok of tokenizeText(rawTag)) {
      tags.add(tok);
    }
  }
  const richnessCount =
    vibe.size + style.size + material.size + color.size + tags.size;
  return { vibe, style, material, color, tags, richnessCount };
}

function countIntersection(a: Set<string>, b: Set<string>): string[] {
  const shared: string[] = [];
  for (const token of a) {
    if (b.has(token)) {
      shared.push(token);
    }
  }
  return shared;
}

const COMPLEMENTARY_UPPER_SLOTS = new Set(["top", "bodysuit"]);
const COMPLEMENTARY_LOWER_SLOTS = new Set(["skirt", "pants", "shorts"]);

function tokenizePreferenceList(items: string[] | undefined): Set<string> {
  const out = new Set<string>();
  for (const item of items ?? []) {
    for (const tok of tokenizeText(item)) {
      out.add(tok);
    }
  }
  return out;
}

/**
 * Automatically mines a user's behavioral taste profile from their saved outfits,
 * AI renders, and builder selections.
 */
export function buildLearnedInterestProfile(
  assets: Asset[],
  personalUsageMap: Record<string, AssetUsageStats>
): LearnedInterestProfile {
  const tally = {
    styles: new Map<string, number>(),
    vibes: new Map<string, number>(),
    colors: new Map<string, number>(),
    materials: new Map<string, number>(),
    tags: new Map<string, number>(),
    categories: new Map<string, number>(),
  };

  const addWeight = (map: Map<string, number>, raw: string | null | undefined, weight: number) => {
    if (!raw) return;
    for (const part of raw.split(/[,/&·•|]+/)) {
      const clean = part.trim();
      if (clean.length < 2) continue;
      const label = toTitleLabel(clean.toLowerCase());
      map.set(label, (map.get(label) ?? 0) + weight);
    }
  };

  for (const asset of assets) {
    const pStats = personalUsageMap[asset.id];
    if (!pStats || pStats.weightedUsage <= 0) continue;

    const w = pStats.weightedUsage;
    const section = getAssetBrowseSection(asset);
    tally.categories.set(
      section.title,
      (tally.categories.get(section.title) ?? 0) + w
    );
    addWeight(tally.styles, asset.style, w);
    addWeight(tally.vibes, asset.vibe, w);
    addWeight(tally.colors, asset.color_name, w);
    addWeight(tally.materials, asset.material, w);
    for (const tag of asset.tags ?? []) {
      addWeight(tally.tags, tag, w * 0.75);
    }
  }

  const topEntries = (map: Map<string, number>, limit = 6) =>
    Array.from(map.entries())
      .map(([label, score]) => ({ label, score: Number(score.toFixed(1)) }))
      .sort((a, b) => b.score - a.score)
      .slice(0, limit);

  return {
    topStyles: topEntries(tally.styles),
    topVibes: topEntries(tally.vibes),
    topColors: topEntries(tally.colors),
    topMaterials: topEntries(tally.materials),
    topTags: topEntries(tally.tags, 8),
    topCategories: topEntries(tally.categories),
  };
}

/**
 * Computes per-asset recommendation scores combining persisted usage statistics
 * ("most used"), user-specific taste & usage ("user interests & personal history"),
 * historical co-occurrence, and contextual outfit/scene compatibility.
 */
export function scoreAssetsForRecommendations(
  assets: Asset[],
  usageMap: Record<string, AssetUsageStats>,
  selectedAssets: Asset[],
  userContext?: UserRecommendationContext | null
): RecommendationSummary {
  const selectedIds = new Set(selectedAssets.map((a) => a.id));
  const selectedSections = new Set(
    selectedAssets.map((a) => getAssetBrowseSection(a).key)
  );
  const hasDressOrFullOutfit =
    selectedSections.has("dress") || selectedSections.has("full outfit");
  const hasUpperGarment =
    selectedSections.has("top") || selectedSections.has("bodysuit");
  const hasLowerGarment =
    selectedSections.has("skirt") ||
    selectedSections.has("pants") ||
    selectedSections.has("shorts");

  const selectedTokenPool = {
    vibe: new Set<string>(),
    style: new Set<string>(),
    material: new Set<string>(),
    color: new Set<string>(),
    tags: new Set<string>(),
  };

  for (const sel of selectedAssets) {
    const tokens = extractAssetTokens(sel);
    tokens.vibe.forEach((t) => selectedTokenPool.vibe.add(t));
    tokens.style.forEach((t) => selectedTokenPool.style.add(t));
    tokens.material.forEach((t) => selectedTokenPool.material.add(t));
    tokens.color.forEach((t) => selectedTokenPool.color.add(t));
    tokens.tags.forEach((t) => selectedTokenPool.tags.add(t));
  }

  const explicitInterests = userContext
    ? {
        style: tokenizePreferenceList(userContext.preferences.preferred_styles),
        vibe: tokenizePreferenceList(userContext.preferences.preferred_vibes),
        color: tokenizePreferenceList(userContext.preferences.preferred_colors),
        material: tokenizePreferenceList(
          userContext.preferences.preferred_materials
        ),
        categories: new Set(
          (userContext.preferences.preferred_categories ?? []).map((c) =>
            c.trim().toLowerCase()
          )
        ),
      }
    : null;

  const learnedTokenWeights = new Map<string, number>();
  if (userContext?.learnedInterests) {
    const groups = [
      userContext.learnedInterests.topVibes,
      userContext.learnedInterests.topStyles,
      userContext.learnedInterests.topColors,
      userContext.learnedInterests.topMaterials,
      userContext.learnedInterests.topTags,
    ];
    for (const items of groups) {
      for (const entry of items) {
        const bonus = Math.min(8, Math.log1p(entry.score) * 2.5);
        for (const tok of tokenizeText(entry.label)) {
          learnedTokenWeights.set(
            tok,
            Math.max(learnedTokenWeights.get(tok) ?? 0, bonus)
          );
        }
      }
    }
  }

  const scoredList: ScoredAsset[] = [];

  for (const asset of assets) {
    const section = getAssetBrowseSection(asset);
    const stats = usageMap[asset.id] ?? {
      usageCount: 0,
      outfitCount: 0,
      generationCount: 0,
      selectionCount: 0,
      weightedUsage: 0,
      lastUsedAt: null,
      coCounts: {},
    };
    const pStats = userContext?.personalUsageMap?.[asset.id];

    // 1. Most Used Score (studio-wide usage + server-computed recency)
    const usageScore =
      Math.log1p(stats.weightedUsage) * 16 + (stats.recencyBoost ?? 0);

    // 2. Personal Usage Score (assets this signed-in user personally relies on)
    const personalUsageCount = pStats?.usageCount ?? 0;
    const personalUsageScore = pStats
      ? Math.log1p(pStats.weightedUsage) * 20 + (pStats.recencyBoost ?? 0)
      : 0;

    // 3. Historical Co-Occurrence Score (weighted personal + studio co-occurrence)
    let coCount = 0;
    if (selectedAssets.length > 0) {
      for (const sel of selectedAssets) {
        if (sel.id !== asset.id) {
          const globalCo = stats.coCounts[sel.id] ?? 0;
          const personalCo = pStats?.coCounts[sel.id] ?? 0;
          coCount += globalCo + personalCo * 2;
        }
      }
    } else {
      coCount = Object.keys(stats.coCounts).length;
    }
    const coOccurrenceScore =
      selectedAssets.length > 0
        ? Math.log1p(coCount) * 24
        : Math.log1p(coCount) * 6;

    // 4. User Interest & Learned Taste Score
    let interestScore = 0;
    const matchedInterestLabels: string[] = [];
    const candidateTokens = extractAssetTokens(asset);

    if (explicitInterests) {
      const styleHit = countIntersection(
        candidateTokens.style,
        explicitInterests.style
      );
      const vibeAndTags = new Set([
        ...candidateTokens.vibe,
        ...candidateTokens.tags,
      ]);
      const vibeHit = countIntersection(vibeAndTags, explicitInterests.vibe);
      const colorHit = countIntersection(
        new Set([...candidateTokens.color, ...candidateTokens.tags]),
        explicitInterests.color
      );
      const materialHit = countIntersection(
        new Set([...candidateTokens.material, ...candidateTokens.tags]),
        explicitInterests.material
      );
      const catHit =
        explicitInterests.categories.has(section.key) ||
        explicitInterests.categories.has(asset.category.toLowerCase()) ||
        explicitInterests.categories.has(asset.slot.toLowerCase());

      interestScore += Math.min(20, vibeHit.length * 10);
      interestScore += Math.min(18, styleHit.length * 9);
      interestScore += Math.min(16, colorHit.length * 8);
      interestScore += Math.min(16, materialHit.length * 8);
      if (catHit) {
        interestScore += 10;
      }

      const interestTokens = [
        ...vibeHit,
        ...colorHit,
        ...materialHit,
        ...styleHit,
      ];
      if (interestTokens.length > 0) {
        matchedInterestLabels.push(
          Array.from(new Set(interestTokens))
            .slice(0, 2)
            .map(toTitleLabel)
            .join(" · ")
        );
      } else if (catHit) {
        matchedInterestLabels.push(section.title);
      }
    }

    if (learnedTokenWeights.size > 0) {
      const allCandidateTokens = new Set([
        ...candidateTokens.vibe,
        ...candidateTokens.style,
        ...candidateTokens.material,
        ...candidateTokens.color,
        ...candidateTokens.tags,
      ]);
      let learnedSum = 0;
      for (const tok of allCandidateTokens) {
        learnedSum += learnedTokenWeights.get(tok) ?? 0;
      }
      interestScore += Math.min(18, learnedSum);
    }

    // 5. Most Likely to Be Used Next Score (slot need + live builder compatibility)
    let likelihoodScore = 0;
    const matchedReasons: string[] = [];

    if (selectedAssets.length > 0) {
      const slotOccupied = selectedSections.has(section.key);

      if (!slotOccupied) {
        // Direct complementary pairing synergy (e.g., Top selected -> Skirts/Pants boosted)
        if (
          hasUpperGarment &&
          !hasLowerGarment &&
          !hasDressOrFullOutfit &&
          COMPLEMENTARY_LOWER_SLOTS.has(section.key)
        ) {
          likelihoodScore += 22;
          matchedReasons.push(`Pairs with ${selectedSections.has("top") ? "Top" : "Bodysuit"}`);
        } else if (
          hasLowerGarment &&
          !hasUpperGarment &&
          !hasDressOrFullOutfit &&
          COMPLEMENTARY_UPPER_SLOTS.has(section.key)
        ) {
          likelihoodScore += 22;
          matchedReasons.push("Pairs with Bottom");
        } else if (
          hasDressOrFullOutfit &&
          (COMPLEMENTARY_UPPER_SLOTS.has(section.key) ||
            COMPLEMENTARY_LOWER_SLOTS.has(section.key))
        ) {
          // Less likely to layer another top/skirt on top of a dress
          likelihoodScore += 2;
        } else {
          likelihoodScore += 15;
        }
      } else if (!selectedIds.has(asset.id)) {
        likelihoodScore += 4;
      }

      const sharedVibe = countIntersection(
        candidateTokens.vibe,
        selectedTokenPool.vibe
      );
      const sharedStyle = countIntersection(
        candidateTokens.style,
        selectedTokenPool.style
      );
      const sharedMaterial = countIntersection(
        candidateTokens.material,
        selectedTokenPool.material
      );
      const sharedColor = countIntersection(
        candidateTokens.color,
        selectedTokenPool.color
      );
      const sharedTags = countIntersection(
        candidateTokens.tags,
        selectedTokenPool.tags
      );

      likelihoodScore += Math.min(18, sharedVibe.length * 7);
      likelihoodScore += Math.min(14, sharedTags.length * 4.5);
      likelihoodScore += Math.min(12, sharedMaterial.length * 6);
      likelihoodScore += Math.min(10, sharedStyle.length * 5);

      if (sharedColor.length > 0) {
        likelihoodScore += Math.min(10, sharedColor.length * 6);
      } else if (
        (section.key === "shoes" ||
          section.key === "bag" ||
          section.key === "outerwear" ||
          section.key === "jewelry") &&
        Array.from(candidateTokens.color).some((c) =>
          NEUTRAL_COLOR_TOKENS.has(c)
        )
      ) {
        // Versatile neutral footwear, bags, or metallic accents pair cleanly across palettes
        likelihoodScore += 5;
      }

      const matchTokens = [
        ...sharedColor,
        ...sharedMaterial,
        ...sharedVibe,
        ...sharedTags,
      ];
      if (matchTokens.length > 0) {
        const uniquePretty = Array.from(new Set(matchTokens))
          .slice(0, 2)
          .map(toTitleLabel)
          .join(" · ");
        matchedReasons.unshift(`Matches ${uniquePretty}`);
      }
    } else {
      // Zero-selection studio baseline: rich metadata + versatile neutrals + essential anchor pieces
      likelihoodScore += Math.min(8, candidateTokens.richnessCount * 0.55);
      if (
        Array.from(candidateTokens.color).some((c) =>
          NEUTRAL_COLOR_TOKENS.has(c)
        )
      ) {
        likelihoodScore += 3;
      }
      if (
        section.key === "dress" ||
        section.key === "top" ||
        section.key === "shoes" ||
        section.key === "pose" ||
        section.key === "background"
      ) {
        likelihoodScore += 2;
      }
    }

    const totalScore = Number(
      (
        usageScore +
        personalUsageScore +
        interestScore +
        coOccurrenceScore +
        likelihoodScore
      ).toFixed(2)
    );

    let reason = "";
    if (selectedAssets.length > 0 && coCount > 0) {
      reason = `Paired together ${coCount}×`;
    } else if (matchedReasons.length > 0) {
      reason = matchedReasons[0];
    } else if (matchedInterestLabels.length > 0) {
      reason = `Matches your ${matchedInterestLabels[0]} interest`;
    } else if (personalUsageCount >= 2) {
      reason = `Your favorite · ${personalUsageCount}×`;
    } else if (personalUsageCount === 1) {
      reason = "Used by you recently";
    } else if (stats.usageCount >= 2) {
      reason = `Most used · ${stats.usageCount}×`;
    } else if (stats.usageCount === 1) {
      reason = "Used recently";
    } else if (
      selectedAssets.length > 0 &&
      !selectedSections.has(section.key)
    ) {
      reason = `Completes ${section.singular}`;
    } else {
      reason = `Top ${section.singular} pick`;
    }

    scoredList.push({
      asset,
      section,
      score: {
        assetId: asset.id,
        sectionKey: section.key,
        sectionTitle: section.title,
        totalScore,
        usageScore,
        personalUsageScore,
        interestScore,
        coOccurrenceScore,
        likelihoodScore,
        usageCount: stats.usageCount,
        personalUsageCount,
        coCount,
        reason,
        isTopPickInSection: false,
      },
    });
  }

  // Group and rank inside each category/shelf
  const topPicksBySection: Record<string, ScoredAsset[]> = {};
  for (const entry of scoredList) {
    if (!topPicksBySection[entry.section.key]) {
      topPicksBySection[entry.section.key] = [];
    }
    topPicksBySection[entry.section.key].push(entry);
  }

  for (const entries of Object.values(topPicksBySection)) {
    entries.sort((a, b) => {
      if (b.score.totalScore !== a.score.totalScore) {
        return b.score.totalScore - a.score.totalScore;
      }
      return (
        new Date(b.asset.created_at).getTime() -
        new Date(a.asset.created_at).getTime()
      );
    });
    if (entries.length > 0) {
      entries[0].score.isTopPickInSection = true;
    }
    if (entries.length > 3 && entries[1].score.totalScore > 0) {
      entries[1].score.isTopPickInSection = true;
    }
  }

  // Diversified round-robin across sections so "Recommended For You" showcases
  // the top picks per category cleanly without letting one category crowd out the strip.
  const orderedSections = Object.values(topPicksBySection).sort((a, b) => {
    const aUnfilled = selectedSections.has(a[0].section.key) ? 1 : 0;
    const bUnfilled = selectedSections.has(b[0].section.key) ? 1 : 0;
    if (aUnfilled !== bUnfilled) return aUnfilled - bUnfilled;
    if (b[0].score.totalScore !== a[0].score.totalScore) {
      return b[0].score.totalScore - a[0].score.totalScore;
    }
    return a[0].section.order - b[0].section.order;
  });

  const overallTopPicks: ScoredAsset[] = [];
  const usedIdsInRoundRobin = new Set<string>();
  const maxSectionLen = Math.max(
    0,
    ...orderedSections.map((group) => group.length)
  );

  for (let pass = 0; pass < maxSectionLen; pass++) {
    for (const group of orderedSections) {
      const candidate = group[pass];
      if (!candidate) continue;
      if (selectedIds.has(candidate.asset.id)) continue;
      if (usedIdsInRoundRobin.has(candidate.asset.id)) continue;
      usedIdsInRoundRobin.add(candidate.asset.id);
      overallTopPicks.push(candidate);
    }
  }

  // Ensure even if every asset is already in selectedAssets, scoresById stays complete
  const scoresById: Record<string, AssetRecommendationScore> = {};
  for (const entry of scoredList) {
    scoresById[entry.asset.id] = entry.score;
  }

  return {
    scoresById,
    topPicksBySection,
    overallTopPicks,
  };
}
