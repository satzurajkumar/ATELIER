export const ASSET_CATEGORIES = [
  "apparel",
  "accessory",
  "background",
  "prop",
  "pose",
] as const;

export type AssetCategory = (typeof ASSET_CATEGORIES)[number];

export const SINGLE_OCCUPANCY_SLOTS = [
  "top",
  "skirt",
  "pants",
  "shorts",
  "dress",
  "outerwear",
  "shoes",
  "inner wear",
  "swimsuit",
  "lingerie",
  "bodysuit",
  "full outfit",
  "outfit set",
  "background",
  "pose",
  "full-body pose",
  "portrait pose",
  "standing pose",
  "seated pose",
  "action pose",
] as const;

export const MULTI_OCCUPANCY_SLOTS = [
  "accessory",
  "bag",
  "jewelry",
  "hat",
  "eyewear",
  "scarf",
  "belt",
  "socks",
  "prop",
  "table",
  "chair",
  "lighting",
] as const;

export const ALL_SLOTS = [
  ...SINGLE_OCCUPANCY_SLOTS,
  ...MULTI_OCCUPANCY_SLOTS,
] as const;

export type AssetSlot = (typeof ALL_SLOTS)[number] | (string & {});

export const CATEGORY_DEFAULT_SLOTS: Record<AssetCategory, string[]> = {
  apparel: [
    "top",
    "skirt",
    "pants",
    "shorts",
    "dress",
    "outerwear",
    "shoes",
    "inner wear",
    "swimsuit",
    "lingerie",
    "bodysuit",
    "full outfit",
    "outfit set",
  ],
  accessory: [
    "bag",
    "jewelry",
    "accessory",
    "hat",
    "eyewear",
    "scarf",
    "belt",
    "socks",
  ],
  background: ["background"],
  prop: ["prop", "table", "chair", "lighting"],
  pose: [
    "pose",
    "full-body pose",
    "portrait pose",
    "standing pose",
    "seated pose",
    "action pose",
  ],
};

export function isSingleOccupancySlot(slot: string): boolean {
  return (SINGLE_OCCUPANCY_SLOTS as readonly string[]).includes(
    slot.toLowerCase()
  );
}

export type StoredAssetMime = "image/png" | "image/webp";
export type ImageConversionFormatOption = "auto" | "png" | "webp";

/**
 * Parses an optional user-supplied output format ("auto", "png", "webp",
 * "image/png", "image/webp") into a concrete StoredAssetMime override,
 * or returns undefined when "auto" / omitted.
 */
export function parseTargetImageFormatOverride(
  raw: unknown
): StoredAssetMime | undefined {
  if (raw === undefined || raw === null) return undefined;
  if (typeof raw !== "string") {
    throw new Error('Invalid target format. Expected "auto", "png", or "webp".');
  }
  const normalized = raw.trim().toLowerCase();
  if (!normalized || normalized === "auto") return undefined;
  if (normalized === "png" || normalized === "image/png") return "image/png";
  if (normalized === "webp" || normalized === "image/webp") return "image/webp";
  throw new Error(
    `Invalid target format "${raw}". Expected "auto", "png", or "webp".`
  );
}

const WEBP_FULL_SCENE_SLOTS = new Set([
  "background",
  "backdrop",
  "scene",
  "environment",
  "full outfit",
  "outfit set",
  "full-outfit",
  "outfit-set",
  "full_outfit",
  "outfit_set",
  "outfit",
  "full set",
  "full look",
  "look",
  "lookbook",
  "co-ord",
  "coord",
  "ensemble",
]);

const PNG_TRANSPARENT_SLOTS = new Set([
  "bag",
  "bags",
  "handbag",
  "purse",
  "tote",
  "clutch",
  "accessory",
  "accessories",
  "jewelry",
  "hat",
  "eyewear",
  "scarf",
  "belt",
  "socks",
  "shoes",
  "shoe",
  "footwear",
  "boots",
  "heels",
  "sneakers",
  "sandals",
  "prop",
  "table",
  "chair",
  "lighting",
]);

/**
 * Resolves whether an asset should be saved as PNG (transparency-preserving items
 * such as bags, accessories, shoes, props, and individual garments) or WebP
 * (full-scene references such as backgrounds, poses, and full outfit sets).
 */
export function getPreferredImageMimeForAsset(
  category: AssetCategory | string,
  slot: string,
  options?: { hasTransparency?: boolean }
): StoredAssetMime {
  const cat = String(category ?? "").trim().toLowerCase();
  const s = String(slot ?? "").trim().toLowerCase();

  if (
    cat === "background" ||
    cat === "pose" ||
    s.includes("background") ||
    s.includes("backdrop") ||
    s.includes("pose") ||
    WEBP_FULL_SCENE_SLOTS.has(s) ||
    s.includes("outfit") ||
    s.endsWith(" set")
  ) {
    return "image/webp";
  }

  if (
    cat === "accessory" ||
    cat === "prop" ||
    cat === "apparel" ||
    PNG_TRANSPARENT_SLOTS.has(s)
  ) {
    return "image/png";
  }

  return options?.hasTransparency ? "image/png" : "image/webp";
}

export const APPAREL_FIT_OPTIONS = [
  "Tailored / Fitted",
  "Relaxed",
  "Oversized",
  "Cropped",
  "Flowy / Bias-cut",
  "Structured",
] as const;

export const ACCESSORY_SCALE_OPTIONS = [
  "Delicate / Minimal",
  "Classic / Medium",
  "Statement / Chunky",
  "Oversized",
  "Structured",
  "Slouchy",
] as const;

export const BG_SETTING_OPTIONS = [
  "Seamless studio",
  "Architectural interior",
  "Industrial loft",
  "Outdoor urban",
  "Garden / Botanical",
  "Coastal / Outdoor",
  "Hospitality / Café",
] as const;

export const BG_LIGHTING_OPTIONS = [
  "Soft diffused daylight",
  "High-key studio flash",
  "Golden hour sun",
  "Moody chiaroscuro",
  "Overcast natural",
  "Warm tungsten",
] as const;

export const PROP_SCALE_OPTIONS = [
  "Small / Handheld",
  "Tabletop",
  "Seated / Medium",
  "Floor-standing / Large",
  "Architectural",
] as const;

export const PROP_PLACEMENT_OPTIONS = [
  "Beside subject",
  "Subject seated / leaning",
  "Foreground accent",
  "Midground",
  "Background accent",
] as const;

export const POSE_FRAMING_OPTIONS = [
  "Full-body",
  "Three-quarter",
  "Upper-body / Waist-up",
  "Close-up portrait",
  "Seated",
  "Walking / In-motion",
] as const;

export const POSE_CAMERA_ANGLES = [
  "Eye-level",
  "Low-angle",
  "High-angle",
  "Three-quarter turn",
  "Side profile",
  "Over-the-shoulder",
] as const;

export const POSE_GAZE_OPTIONS = [
  "Looking at camera",
  "Looking away",
  "Side glance",
  "Eyes closed / Serene",
  "Candid / Downward",
] as const;

export interface AssetStructuredMetadata {
  // Apparel
  fit?: string;
  // Apparel & Accessory shared details
  details?: string;
  // Accessory & Prop
  scale?: string;
  placement?: string;
  // Background
  setting?: string;
  lighting?: string;
  depth?: string;
  scene_notes?: string;
  // Prop
  prop_notes?: string;
  // Pose
  framing?: string;
  camera_angle?: string;
  gaze?: string;
  pose_notes?: string;
}

const CATEGORY_METADATA_KEYS: Record<
  AssetCategory,
  ReadonlyArray<keyof AssetStructuredMetadata>
> = {
  pose: ["framing", "camera_angle", "gaze", "pose_notes"],
  background: ["setting", "lighting", "depth", "scene_notes"],
  prop: ["scale", "placement", "prop_notes"],
  accessory: ["scale", "placement", "details"],
  apparel: ["fit", "details"],
};

const METADATA_ALIASES: Partial<
  Record<keyof AssetStructuredMetadata, string[]>
> = {
  camera_angle: ["cameraAngle"],
  pose_notes: ["poseNotes"],
  scene_notes: ["sceneNotes"],
  prop_notes: ["propNotes"],
};

/**
 * Extracts normalized category-specific metadata fields from form state or JSON input,
 * preserving any additional custom metadata keys passed via `extraMetadata`.
 */
export function buildCategoryMetadata(
  source: Record<string, unknown>,
  category: AssetCategory,
  extraMetadata?: Record<string, unknown>
): Record<string, unknown> {
  const result: Record<string, unknown> = { ...(extraMetadata ?? {}) };
  const mergedSource: Record<string, unknown> = {
    ...(extraMetadata ?? {}),
    ...source,
  };

  for (const key of CATEGORY_METADATA_KEYS[category]) {
    const candidates = [key, ...(METADATA_ALIASES[key] ?? [])];
    for (const candidate of candidates) {
      const val = mergedSource[candidate];
      if (typeof val === "string" && val.trim()) {
        result[key] = val.trim();
        break;
      }
    }
  }

  return result;
}

/**
 * Parses comma-separated or JSON array tag values consistently across upload and batch import.
 */
export function parseTagsValue(raw: unknown): string[] | undefined {
  if (raw === undefined) return undefined;
  if (raw === null) return [];
  if (Array.isArray(raw)) {
    return raw.map((t) => String(t).trim()).filter(Boolean);
  }
  if (typeof raw === "string") {
    const trimmed = raw.trim();
    if (!trimmed) return [];
    if (trimmed.startsWith("[")) {
      try {
        const parsed = JSON.parse(trimmed);
        if (Array.isArray(parsed)) {
          return parsed.map((t) => String(t).trim()).filter(Boolean);
        }
      } catch {
        // fall through to comma-separated parsing
      }
    }
    return trimmed
      .split(",")
      .map((t) => t.trim())
      .filter(Boolean);
  }
  return [];
}

function readMetaString(
  raw: Record<string, unknown>,
  key: keyof AssetStructuredMetadata
): string {
  const val = raw[key];
  return typeof val === "string" ? val : "";
}

export function getAssetMetadata(asset: Asset): AssetStructuredMetadata {
  const raw = asset.metadata ?? {};
  return {
    fit: readMetaString(raw, "fit"),
    details: readMetaString(raw, "details"),
    scale: readMetaString(raw, "scale"),
    placement: readMetaString(raw, "placement"),
    setting: readMetaString(raw, "setting"),
    lighting: readMetaString(raw, "lighting"),
    depth: readMetaString(raw, "depth"),
    scene_notes: readMetaString(raw, "scene_notes"),
    prop_notes: readMetaString(raw, "prop_notes"),
    framing: readMetaString(raw, "framing"),
    camera_angle: readMetaString(raw, "camera_angle"),
    gaze: readMetaString(raw, "gaze"),
    pose_notes: readMetaString(raw, "pose_notes"),
  };
}

export interface AssetDisplayInfo {
  showColorSwatch: boolean;
  primaryColumn: string;
  badges: string[];
  notes: string;
  summaryLine: string;
}

/**
 * Normalizes category-specific fields for cards, tables, and builder rows.
 */
export function getAssetDisplayInfo(asset: Asset): AssetDisplayInfo {
  const meta = getAssetMetadata(asset);

  switch (asset.category) {
    case "pose": {
      const badges = [
        meta.framing,
        meta.camera_angle,
        meta.gaze,
        asset.style,
      ].filter(Boolean) as string[];
      return {
        showColorSwatch: false,
        primaryColumn:
          [meta.framing, meta.camera_angle].filter(Boolean).join(" · ") || "—",
        badges,
        notes: meta.pose_notes || "",
        summaryLine:
          [meta.framing, meta.camera_angle, meta.gaze, asset.vibe]
            .filter(Boolean)
            .join(" · ") || "Pose reference",
      };
    }

    case "background": {
      const badges = [
        meta.setting,
        meta.lighting,
        meta.depth,
        asset.style,
      ].filter(Boolean) as string[];
      return {
        showColorSwatch: Boolean(asset.color_hex),
        primaryColumn:
          asset.color_name || meta.setting || asset.color_hex || "—",
        badges,
        notes: meta.scene_notes || "",
        summaryLine:
          [meta.setting, meta.lighting, asset.color_name, asset.vibe]
            .filter(Boolean)
            .join(" · ") || "Background",
      };
    }

    case "prop": {
      const badges = [
        asset.material,
        meta.scale,
        meta.placement,
        asset.style,
      ].filter(Boolean) as string[];
      return {
        showColorSwatch: Boolean(asset.color_hex),
        primaryColumn: asset.color_name || asset.color_hex || "—",
        badges,
        notes: meta.prop_notes || "",
        summaryLine:
          [asset.material, meta.scale, meta.placement, asset.vibe]
            .filter(Boolean)
            .join(" · ") || asset.category,
      };
    }

    case "accessory": {
      const badges = [
        asset.material,
        meta.scale,
        meta.placement,
        asset.style,
      ].filter(Boolean) as string[];
      return {
        showColorSwatch: Boolean(asset.color_hex),
        primaryColumn: asset.color_name || asset.color_hex || "—",
        badges,
        notes: meta.details || "",
        summaryLine:
          [asset.color_name, asset.material, meta.placement, asset.vibe]
            .filter(Boolean)
            .join(" · ") || asset.category,
      };
    }

    case "apparel":
    default: {
      const badges = [asset.material, meta.fit, asset.style].filter(
        Boolean
      ) as string[];
      return {
        showColorSwatch: Boolean(asset.color_hex),
        primaryColumn: asset.color_name || asset.color_hex || "—",
        badges,
        notes: meta.details || "",
        summaryLine:
          [asset.color_name, asset.material, meta.fit, asset.vibe]
            .filter(Boolean)
            .join(" · ") || asset.category,
      };
    }
  }
}

export const USER_ROLES = ["admin", "contributor", "user"] as const;
export type UserRole = (typeof USER_ROLES)[number];

export interface UserInterestPreferences {
  preferred_styles: string[];
  preferred_vibes: string[];
  preferred_colors: string[];
  preferred_materials: string[];
  preferred_categories: string[];
}

export interface UserProfile extends UserInterestPreferences {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  bio: string;
  avatar_color: string;
  is_active: boolean;
  last_login_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface LearnedInterestProfile {
  topStyles: Array<{ label: string; score: number }>;
  topVibes: Array<{ label: string; score: number }>;
  topColors: Array<{ label: string; score: number }>;
  topMaterials: Array<{ label: string; score: number }>;
  topTags: Array<{ label: string; score: number }>;
  topCategories: Array<{ label: string; score: number }>;
}

export const PROFILE_STYLE_OPTIONS = [
  "Minimalist",
  "Editorial",
  "Romantic",
  "Gothic",
  "Vintage",
  "Casual Chic",
  "Avant garde",
  "Formal",
] as const;

export const PROFILE_VIBE_OPTIONS = [
  "Coquette",
  "Evening Wear",
  "Luxury Minimalist",
  "Dark Feminine",
  "Garden Party",
  "Party Glam",
  "Sophisticated",
  "Streetwear",
] as const;

export const PROFILE_COLOR_OPTIONS = [
  "Black",
  "White / Ivory",
  "Blush Pink",
  "Crimson",
  "Burgundy",
  "Deep Purple",
  "Gold",
  "Silver",
] as const;

export const PROFILE_MATERIAL_OPTIONS = [
  "Satin",
  "Silk",
  "Velvet",
  "Lace",
  "Patent Leather",
  "Chiffon",
  "Cotton Blend",
  "Metallic",
] as const;

export const PROFILE_FOCUS_CATEGORY_OPTIONS = [
  "dress",
  "top",
  "skirt",
  "bodysuit",
  "shoes",
  "bag",
  "jewelry",
  "pose",
  "prop",
  "background",
] as const;

export function canAccessAssetManager(role?: UserRole | null): boolean {
  return role === "admin" || role === "contributor";
}

export function canEditAssetRecord(
  user: { id: string; role: UserRole } | null | undefined,
  asset: { created_by?: string | null }
): boolean {
  if (!user) return false;
  if (user.role === "admin") return true;
  if (user.role === "contributor") {
    return asset.created_by === user.id;
  }
  return false;
}

export function canBatchUploadAssets(role?: UserRole | null): boolean {
  return role === "admin";
}

export function canPermanentlyDeleteAsset(role?: UserRole | null): boolean {
  return role === "admin";
}

export function canManageUsers(role?: UserRole | null): boolean {
  return role === "admin";
}

export function canViewAnalytics(role?: UserRole | null): boolean {
  return role === "admin";
}

export const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isValidUuid(value: unknown): value is string {
  return typeof value === "string" && UUID_REGEX.test(value.trim());
}

export const MAX_IMAGE_UPLOAD_BYTES = 20 * 1024 * 1024; // 20 MB per uploaded image
export const MAX_IMAGE_PIXELS = 40_000_000; // 40 MP decompression safeguard
export const MAX_BATCH_ZIP_BYTES = 100 * 1024 * 1024; // 100 MB compressed ZIP upload
export const MAX_BATCH_ZIP_FILES = 250; // max image + JSON files per batch ZIP
export const MAX_BATCH_UNCOMPRESSED_BYTES = 250 * 1024 * 1024; // 250 MB cumulative uncompressed
export const MAX_BATCH_JSON_BYTES = 1 * 1024 * 1024; // 1 MB per JSON descriptor/manifest

export const SEMANTIC_SEARCH_MODES = ["hybrid", "semantic", "keyword"] as const;
export type SemanticSearchMode = (typeof SEMANTIC_SEARCH_MODES)[number];

export interface SemanticSearchMeta {
  query: string;
  mode: SemanticSearchMode;
  backend: "pgvector" | "pg-array" | "sql-like";
  embeddingProvider: string;
  embeddingModel: string;
  embeddingDim: number;
  totalMatched: number;
  indexedCatalogCount: number;
  latencyMs: number;
  autoIndexedCount: number;
}

export interface VectorIndexStatus {
  pgvectorAvailable: boolean;
  pgvectorEnabled: boolean;
  activeBackend: "pgvector" | "pg-array";
  embeddingProvider: string;
  embeddingModel: string;
  embeddingDim: number;
  totalActiveAssets: number;
  indexedAssetsCount: number;
  staleOrMissingCount: number;
}

export interface Asset {
  id: string;
  name: string;
  category: AssetCategory;
  slot: string;
  image_url: string;
  file_key: string;
  file_type: "image/png" | "image/webp";
  style: string | null;
  color_name: string | null;
  color_hex: string | null;
  material: string | null;
  vibe: string | null;
  tags: string[];
  metadata: Record<string, unknown>;
  created_by?: string | null;
  creator_name?: string | null;
  is_archived: boolean;
  created_at: string;
  updated_at: string;
  semantic_score?: number;
  keyword_score?: number;
  search_score?: number;
}

export interface OutfitAssetItem {
  outfit_id: string;
  asset_id: string;
  slot_used: string;
  z_index: number;
  transform: Record<string, unknown>;
  added_at: string;
  asset?: Asset;
}

export interface Outfit {
  id: string;
  user_id?: string | null;
  title: string;
  compiled_prompt: string | null;
  notes: string | null;
  metadata: Record<string, unknown>;
  is_archived: boolean;
  created_at: string;
  updated_at: string;
  assets?: OutfitAssetItem[];
}

export interface Generation {
  id: string;
  user_id?: string | null;
  outfit_id: string | null;
  provider: string;
  model: string | null;
  prompt: string;
  reference_asset_ids: string[];
  image_url: string | null;
  file_key: string | null;
  status: "pending" | "completed" | "failed";
  error_message: string | null;
  settings: Record<string, unknown>;
  created_at: string;
}

/**
 * Compiles selected assets into a rich, cohesive studio photography prompt.
 */
export function compileOutfitPrompt(assets: Asset[]): string {
  if (assets.length === 0) {
    return "";
  }

  const formatModifiers = (items: Array<string | null | undefined>) => {
    const clean = items.map((i) => i?.trim()).filter(Boolean) as string[];
    return clean.length > 0 ? ` (${clean.join(", ")})` : "";
  };

  const describeApparelOrAccessory = (asset: Asset): string => {
    const meta = getAssetMetadata(asset);
    const core = [
      asset.color_name,
      asset.material,
      asset.style,
      asset.name,
    ]
      .filter(Boolean)
      .join(" ");
    const extras = formatModifiers([
      meta.fit,
      meta.scale,
      meta.placement,
      meta.details,
      asset.vibe ? `${asset.vibe} vibe` : null,
    ]);
    return `${core}${extras}`;
  };

  const describeProp = (asset: Asset): string => {
    const meta = getAssetMetadata(asset);
    const core = [
      asset.color_name,
      asset.material,
      asset.style,
      asset.name,
    ]
      .filter(Boolean)
      .join(" ");
    const extras = formatModifiers([
      meta.scale,
      meta.placement,
      meta.prop_notes,
      asset.vibe ? `${asset.vibe} vibe` : null,
    ]);
    return `${core}${extras}`;
  };

  const describeBackground = (asset: Asset): string => {
    const meta = getAssetMetadata(asset);
    const core = [
      asset.color_name ? `${asset.color_name}-toned` : null,
      meta.setting,
      asset.style,
      asset.name,
    ]
      .filter(Boolean)
      .join(" ");
    const extras = formatModifiers([
      meta.lighting,
      meta.depth,
      meta.scene_notes,
      asset.vibe ? `${asset.vibe} atmosphere` : null,
    ]);
    return `${core}${extras}`;
  };

  const describePoseAsset = (asset: Asset): string => {
    const meta = getAssetMetadata(asset);
    const details = [
      meta.framing,
      meta.camera_angle,
      meta.gaze,
      meta.pose_notes,
    ].filter(Boolean);
    const base =
      details.length > 0 ? `${asset.name}: ${details.join(", ")}` : asset.name;
    const modifiers = formatModifiers([
      asset.style,
      asset.vibe ? `${asset.vibe} energy` : null,
    ]);
    return `${base}${modifiers}`;
  };

  const apparel = assets.filter((a) => a.category === "apparel");
  const accessories = assets.filter((a) => a.category === "accessory");
  const poses = assets.filter((a) => a.category === "pose");
  const backgrounds = assets.filter((a) => a.category === "background");
  const props = assets.filter((a) => a.category === "prop");

  const vibes = Array.from(
    new Set(assets.map((a) => a.vibe?.trim()).filter(Boolean))
  ) as string[];
  const styles = Array.from(
    new Set(assets.map((a) => a.style?.trim()).filter(Boolean))
  ) as string[];

  const clauses: string[] = [
    "High-fashion editorial studio photography, lookbook shot, crisp focus, realistic fabric drape and natural studio lighting.",
  ];

  if (poses.length > 0) {
    clauses.push(
      `Pose & framing reference (${poses.map((a) => `${a.slot} — ${describePoseAsset(a)}`).join("; ")}) — match the subject posture, limb placement, head orientation, and camera framing from the pose reference image.`
    );
  }

  if (apparel.length > 0) {
    clauses.push(
      `Subject wearing ${apparel.map((a) => `${a.slot}: ${describeApparelOrAccessory(a)}`).join("; ")}.`
    );
  }

  if (accessories.length > 0) {
    clauses.push(
      `Styled with accessories: ${accessories.map(describeApparelOrAccessory).join(", ")}.`
    );
  }

  if (props.length > 0) {
    clauses.push(
      `Scene props included: ${props.map(describeProp).join(", ")}.`
    );
  }

  if (backgrounds.length > 0) {
    clauses.push(
      `Set against ${backgrounds.map(describeBackground).join(", ")}.`
    );
  } else {
    clauses.push("Set against a clean neutral seamless studio backdrop.");
  }

  if (styles.length > 0 || vibes.length > 0) {
    const aestheticBits: string[] = [];
    if (styles.length > 0) aestheticBits.push(`style: ${styles.join(", ")}`);
    if (vibes.length > 0) aestheticBits.push(`mood: ${vibes.join(", ")}`);
    clauses.push(`Overall aesthetic — ${aestheticBits.join(" | ")}.`);
  }

  return clauses.join(" ");
}
