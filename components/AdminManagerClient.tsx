/* eslint-disable @next/next/no-img-element */
"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Archive,
  ArchiveRestore,
  BarChart3,
  CheckCircle2,
  Database,
  Download,
  Edit3,
  FileArchive,
  ImagePlus,
  Loader2,
  Lock,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Upload,
  Users,
  X,
} from "lucide-react";
import { useAuth } from "./AuthProvider";
import {
  ACCESSORY_SCALE_OPTIONS,
  ALL_SLOTS,
  APPAREL_FIT_OPTIONS,
  ASSET_CATEGORIES,
  BG_LIGHTING_OPTIONS,
  BG_SETTING_OPTIONS,
  CATEGORY_DEFAULT_SLOTS,
  POSE_CAMERA_ANGLES,
  POSE_FRAMING_OPTIONS,
  POSE_GAZE_OPTIONS,
  PROP_PLACEMENT_OPTIONS,
  PROP_SCALE_OPTIONS,
  USER_ROLES,
  buildCategoryMetadata,
  canAccessAssetManager,
  canBatchUploadAssets,
  canEditAssetRecord,
  canManageUsers,
  canPermanentlyDeleteAsset,
  getAssetDisplayInfo,
  getAssetMetadata,
  getPreferredImageMimeForAsset,
  type Asset,
  type AssetCategory,
  type ImageConversionFormatOption,
  type UserProfile,
  type UserRole,
  type VectorIndexStatus,
} from "@/lib/types";

interface UploadFormState {
  name: string;
  category: AssetCategory;
  slot: string;
  style: string;
  color_name: string;
  color_hex: string;
  material: string;
  vibe: string;
  tags: string;
  // Apparel
  fit: string;
  details: string;
  // Accessory & Prop
  scale: string;
  placement: string;
  prop_notes: string;
  // Background
  setting: string;
  lighting: string;
  depth: string;
  scene_notes: string;
  // Pose
  framing: string;
  camera_angle: string;
  gaze: string;
  pose_notes: string;
}

const INITIAL_UPLOAD_STATE: UploadFormState = {
  name: "",
  category: "apparel",
  slot: "top",
  style: "",
  color_name: "",
  color_hex: "#1c1917",
  material: "",
  vibe: "",
  tags: "",
  fit: "",
  details: "",
  scale: "",
  placement: "",
  prop_notes: "",
  setting: "",
  lighting: "",
  depth: "",
  scene_notes: "",
  framing: "",
  camera_angle: "",
  gaze: "",
  pose_notes: "",
};

const TAG_PLACEHOLDERS: Record<AssetCategory, string> = {
  apparel: "spring, evening, tailored",
  accessory: "gold, structured, minimal",
  background: "studio, daylight, warm",
  prop: "travertine, architectural, mid-century",
  pose: "contrapposto, studio, standing",
};

const NAME_PLACEHOLDERS: Record<AssetCategory, string> = {
  apparel: "e.g., Ivory Silk Bias Skirt",
  accessory: "e.g., Sculptural Gold Cuff",
  background: "e.g., Warm Plaster Cyclorama",
  prop: "e.g., Low Travertine Plinth",
  pose: "e.g., Editorial Contrapposto",
};

function buildAssetMetadata(form: UploadFormState): Record<string, unknown> {
  return buildCategoryMetadata(
    form as unknown as Record<string, unknown>,
    form.category
  );
}

const IMAGE_EXTENSION_REGEX =
  /\.(png|jpe?g|webp|gif|avif|tiff?|bmp|svg|heic|heif)$/i;

interface BatchItemReport {
  file: string;
  jsonFile: string | null;
  status: "imported" | "failed" | "skipped";
  sourceFormat?: string;
  outputFileType?: "image/png" | "image/webp";
  error?: string;
}

interface BatchUploadReport {
  totalImages: number;
  importedCount: number;
  failedCount: number;
  skippedCount: number;
  results: BatchItemReport[];
  orphanJsonFiles: string[];
  error?: string;
}

const SAMPLE_BATCH_JSON = {
  name: "Black Patent Strappy Stiletto Heels",
  category: "apparel",
  slot: "shoes",
  color_name: "Jet Black",
  color_hex: "#141414",
  material: "Patent Leather",
  style: "Editorial",
  vibe: "Evening, Sharp",
  fit: "Structured",
  details: "Pointed toe, stiletto heel, delicate ankle strap",
  tags: ["shoes", "heels", "patent", "evening"],
};

const INPUT_CLASS =
  "w-full rounded-lg border border-stone-200 bg-stone-50 px-2.5 py-1.5 text-xs text-stone-900 focus:border-stone-400 focus:bg-white focus:outline-none";

function FormatConverterSelector({
  value,
  onChange,
  autoMime,
  batchMode = false,
}: {
  value: ImageConversionFormatOption;
  onChange: (next: ImageConversionFormatOption) => void;
  autoMime?: "image/png" | "image/webp";
  batchMode?: boolean;
}) {
  const effectiveMime =
    value === "png"
      ? "image/png"
      : value === "webp"
        ? "image/webp"
        : autoMime ?? "image/webp";

  const options: Array<{ id: ImageConversionFormatOption; label: string }> = [
    { id: "auto", label: "Auto" },
    { id: "png", label: "PNG" },
    { id: "webp", label: "WebP" },
  ];

  return (
    <div className="rounded-xl border border-stone-200 bg-stone-50 px-3 py-2 space-y-1.5 text-[11px]">
      <div className="flex items-center justify-between gap-2">
        <span className="font-medium text-stone-700">
          Middleware Format Converter
        </span>
        <div
          role="group"
          aria-label="Middleware target image format"
          className="inline-flex rounded-lg border border-stone-200 bg-stone-100 p-0.5 text-[11px] font-medium"
        >
          {options.map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => onChange(opt.id)}
              aria-pressed={value === opt.id}
              className={`rounded-md px-2.5 py-0.5 transition-colors ${
                value === opt.id
                  ? "bg-white text-stone-900 shadow-2xs"
                  : "text-stone-600 hover:text-stone-900"
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-1.5 text-[10px]">
        <span className="text-stone-500">
          {value === "auto"
            ? batchMode
              ? "Auto-selected per each asset's category & slot"
              : "Auto-selected from category & slot"
            : batchMode
              ? "Manual batch default (JSON output_format overrides)"
              : "Manual format override active"}
        </span>

        {batchMode && value === "auto" ? (
          <span className="rounded bg-stone-200 px-1.5 py-0.5 font-semibold text-stone-800">
            PNG / WebP by type
          </span>
        ) : effectiveMime === "image/png" ? (
          <span className="rounded bg-sky-100 px-1.5 py-0.5 font-semibold text-sky-900">
            {value === "auto"
              ? "PNG · Transparency preserved"
              : "PNG · Manual override"}
          </span>
        ) : (
          <span className="rounded bg-stone-200 px-1.5 py-0.5 font-semibold text-stone-800">
            {value === "auto"
              ? "WebP · Reference optimized"
              : "WebP · Manual override"}
          </span>
        )}
      </div>
    </div>
  );
}

function ColorFields<T extends UploadFormState>({
  state,
  onChange,
  label = "Color Name",
  placeholder = "e.g., Espresso",
  hexLabel = "Color Hex",
}: {
  state: T;
  onChange: (next: T) => void;
  label?: string;
  placeholder?: string;
  hexLabel?: string;
}) {
  const hexText = state.color_hex ?? "#1c1917";
  const pickerHex = /^#[0-9a-fA-F]{6}$/.test(hexText) ? hexText : "#1c1917";

  return (
    <div className="grid grid-cols-2 gap-2.5">
      <div>
        <label className="block text-[11px] font-medium text-stone-700 mb-1">
          {label}
        </label>
        <input
          type="text"
          value={state.color_name ?? ""}
          onChange={(e) => onChange({ ...state, color_name: e.target.value })}
          placeholder={placeholder}
          className={INPUT_CLASS}
        />
      </div>

      <div>
        <label className="block text-[11px] font-medium text-stone-700 mb-1">
          {hexLabel}
        </label>
        <div className="flex items-center gap-2">
          <input
            type="color"
            value={pickerHex}
            onChange={(e) => onChange({ ...state, color_hex: e.target.value })}
            className="h-8 w-10 cursor-pointer rounded border border-stone-200 bg-white p-0.5"
          />
          <input
            type="text"
            value={hexText}
            onChange={(e) => onChange({ ...state, color_hex: e.target.value })}
            className="w-full rounded-lg border border-stone-200 bg-stone-50 px-2 py-1.5 font-mono text-xs text-stone-900 focus:border-stone-400 focus:outline-none"
          />
        </div>
      </div>
    </div>
  );
}

function AssetMetadataFields<T extends UploadFormState>({
  state,
  onChange,
}: {
  state: T;
  onChange: (next: T) => void;
}) {
  switch (state.category) {
    case "pose":
      return (
        <div key="pose" className="space-y-3">
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-[11px] font-medium text-stone-700 mb-1">
                Framing / Posture
              </label>
              <select
                value={state.framing ?? ""}
                onChange={(e) => onChange({ ...state, framing: e.target.value })}
                className={INPUT_CLASS}
              >
                <option value="">Select framing...</option>
                {POSE_FRAMING_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-stone-700 mb-1">
                Camera Angle
              </label>
              <select
                value={state.camera_angle ?? ""}
                onChange={(e) =>
                  onChange({ ...state, camera_angle: e.target.value })
                }
                className={INPUT_CLASS}
              >
                <option value="">Select angle...</option>
                {POSE_CAMERA_ANGLES.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="block text-[11px] font-medium text-stone-700 mb-1">
                Gaze / Expression
              </label>
              <select
                value={state.gaze ?? ""}
                onChange={(e) => onChange({ ...state, gaze: e.target.value })}
                className={INPUT_CLASS}
              >
                <option value="">Select gaze...</option>
                {POSE_GAZE_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-stone-700 mb-1">
                Shoot Style
              </label>
              <input
                type="text"
                value={state.style ?? ""}
                onChange={(e) => onChange({ ...state, style: e.target.value })}
                placeholder="Lookbook, Runway"
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label className="block text-[11px] font-medium text-stone-700 mb-1">
                Energy / Vibe
              </label>
              <input
                type="text"
                value={state.vibe ?? ""}
                onChange={(e) => onChange({ ...state, vibe: e.target.value })}
                placeholder="Confident, Poised"
                className={INPUT_CLASS}
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-stone-700 mb-1">
              Pose Description &amp; Body Mechanics
            </label>
            <textarea
              rows={2}
              value={state.pose_notes ?? ""}
              onChange={(e) =>
                onChange({ ...state, pose_notes: e.target.value })
              }
              placeholder="e.g., Weight shifted on left hip, right hand in pocket, relaxed shoulders, chin slightly lifted"
              className={INPUT_CLASS}
            />
          </div>
        </div>
      );

    case "background":
      return (
        <div key="background" className="space-y-3">
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-[11px] font-medium text-stone-700 mb-1">
                Environment / Setting
              </label>
              <select
                value={state.setting ?? ""}
                onChange={(e) => onChange({ ...state, setting: e.target.value })}
                className={INPUT_CLASS}
              >
                <option value="">Select setting...</option>
                {BG_SETTING_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-stone-700 mb-1">
                Lighting
              </label>
              <select
                value={state.lighting ?? ""}
                onChange={(e) =>
                  onChange({ ...state, lighting: e.target.value })
                }
                className={INPUT_CLASS}
              >
                <option value="">Select lighting...</option>
                {BG_LIGHTING_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <ColorFields
            state={state}
            onChange={onChange}
            label="Backdrop Tone"
            placeholder="e.g., Warm Sandstone"
            hexLabel="Tone Hex"
          />

          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="block text-[11px] font-medium text-stone-700 mb-1">
                Depth / Surface
              </label>
              <input
                type="text"
                value={state.depth ?? ""}
                onChange={(e) => onChange({ ...state, depth: e.target.value })}
                placeholder="Shallow bokeh, Plaster"
                className={INPUT_CLASS}
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-stone-700 mb-1">
                Set Style
              </label>
              <input
                type="text"
                value={state.style ?? ""}
                onChange={(e) => onChange({ ...state, style: e.target.value })}
                placeholder="Brutalist, Parisian"
                className={INPUT_CLASS}
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-stone-700 mb-1">
                Atmosphere / Vibe
              </label>
              <input
                type="text"
                value={state.vibe ?? ""}
                onChange={(e) => onChange({ ...state, vibe: e.target.value })}
                placeholder="Airy, Moody"
                className={INPUT_CLASS}
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-stone-700 mb-1">
              Scene &amp; Shadow Notes
            </label>
            <textarea
              rows={2}
              value={state.scene_notes ?? ""}
              onChange={(e) =>
                onChange({ ...state, scene_notes: e.target.value })
              }
              placeholder="e.g., Textured limewash wall with directional window shadow falling left-to-right"
              className={INPUT_CLASS}
            />
          </div>
        </div>
      );

    case "prop":
      return (
        <div key="prop" className="space-y-3">
          <ColorFields
            state={state}
            onChange={onChange}
            label="Color / Tone"
            placeholder="e.g., Cream Travertine"
            hexLabel="Tone Hex"
          />

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-[11px] font-medium text-stone-700 mb-1">
                Object Scale / Size
              </label>
              <select
                value={state.scale ?? ""}
                onChange={(e) => onChange({ ...state, scale: e.target.value })}
                className={INPUT_CLASS}
              >
                <option value="">Select scale...</option>
                {PROP_SCALE_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-stone-700 mb-1">
                Scene Placement
              </label>
              <select
                value={state.placement ?? ""}
                onChange={(e) =>
                  onChange({ ...state, placement: e.target.value })
                }
                className={INPUT_CLASS}
              >
                <option value="">Select placement...</option>
                {PROP_PLACEMENT_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="block text-[11px] font-medium text-stone-700 mb-1">
                Material / Surface
              </label>
              <input
                type="text"
                value={state.material ?? ""}
                onChange={(e) =>
                  onChange({ ...state, material: e.target.value })
                }
                placeholder="Travertine, Walnut"
                className={INPUT_CLASS}
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-stone-700 mb-1">
                Design Style
              </label>
              <input
                type="text"
                value={state.style ?? ""}
                onChange={(e) => onChange({ ...state, style: e.target.value })}
                placeholder="Mid-century, Sculptural"
                className={INPUT_CLASS}
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-stone-700 mb-1">
                Vibe
              </label>
              <input
                type="text"
                value={state.vibe ?? ""}
                onChange={(e) => onChange({ ...state, vibe: e.target.value })}
                placeholder="Gallery, Organic"
                className={INPUT_CLASS}
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-stone-700 mb-1">
              Prop Description &amp; Interaction
            </label>
            <textarea
              rows={2}
              value={state.prop_notes ?? ""}
              onChange={(e) =>
                onChange({ ...state, prop_notes: e.target.value })
              }
              placeholder="e.g., Matte fluted pedestal beside subject's left hip, matte ceramic finish"
              className={INPUT_CLASS}
            />
          </div>
        </div>
      );

    case "accessory":
      return (
        <div key="accessory" className="space-y-3">
          <ColorFields
            state={state}
            onChange={onChange}
            label="Color / Finish"
            placeholder="e.g., Brushed Gold, Espresso"
            hexLabel="Finish Hex"
          />

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-[11px] font-medium text-stone-700 mb-1">
                Scale / Proportion
              </label>
              <select
                value={state.scale ?? ""}
                onChange={(e) => onChange({ ...state, scale: e.target.value })}
                className={INPUT_CLASS}
              >
                <option value="">Select scale...</option>
                {ACCESSORY_SCALE_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-stone-700 mb-1">
                Placement / Wearing Style
              </label>
              <input
                type="text"
                value={state.placement ?? ""}
                onChange={(e) =>
                  onChange({ ...state, placement: e.target.value })
                }
                placeholder="Crossbody, Left wrist, Layered"
                className={INPUT_CLASS}
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="block text-[11px] font-medium text-stone-700 mb-1">
                Material
              </label>
              <input
                type="text"
                value={state.material ?? ""}
                onChange={(e) =>
                  onChange({ ...state, material: e.target.value })
                }
                placeholder="Calfskin, 18k gold"
                className={INPUT_CLASS}
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-stone-700 mb-1">
                Style
              </label>
              <input
                type="text"
                value={state.style ?? ""}
                onChange={(e) => onChange({ ...state, style: e.target.value })}
                placeholder="Sculptural, Vintage"
                className={INPUT_CLASS}
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-stone-700 mb-1">
                Vibe
              </label>
              <input
                type="text"
                value={state.vibe ?? ""}
                onChange={(e) => onChange({ ...state, vibe: e.target.value })}
                placeholder="Quiet luxury, Chic"
                className={INPUT_CLASS}
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-stone-700 mb-1">
              Hardware &amp; Styling Details
            </label>
            <input
              type="text"
              value={state.details ?? ""}
              onChange={(e) => onChange({ ...state, details: e.target.value })}
              placeholder="e.g., Brass clasp, crinkled leather grain, worn over shoulder"
              className={INPUT_CLASS}
            />
          </div>
        </div>
      );

    case "apparel":
    default:
      return (
        <div key="apparel" className="space-y-3">
          <ColorFields state={state} onChange={onChange} />

          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="block text-[11px] font-medium text-stone-700 mb-1">
                Style
              </label>
              <input
                type="text"
                value={state.style ?? ""}
                onChange={(e) => onChange({ ...state, style: e.target.value })}
                placeholder="Minimalist"
                className={INPUT_CLASS}
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-stone-700 mb-1">
                Material
              </label>
              <input
                type="text"
                value={state.material ?? ""}
                onChange={(e) =>
                  onChange({ ...state, material: e.target.value })
                }
                placeholder="Silk, Linen"
                className={INPUT_CLASS}
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-stone-700 mb-1">
                Vibe
              </label>
              <input
                type="text"
                value={state.vibe ?? ""}
                onChange={(e) => onChange({ ...state, vibe: e.target.value })}
                placeholder="Editorial"
                className={INPUT_CLASS}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-[11px] font-medium text-stone-700 mb-1">
                Fit / Silhouette
              </label>
              <select
                value={state.fit ?? ""}
                onChange={(e) => onChange({ ...state, fit: e.target.value })}
                className={INPUT_CLASS}
              >
                <option value="">Select fit...</option>
                {APPAREL_FIT_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-stone-700 mb-1">
                Construction / Pattern Details
              </label>
              <input
                type="text"
                value={state.details ?? ""}
                onChange={(e) =>
                  onChange({ ...state, details: e.target.value })
                }
                placeholder="Bias-cut, pleated waist"
                className={INPUT_CLASS}
              />
            </div>
          </div>
        </div>
      );
  }
}

interface AdminManagedUser extends UserProfile {
  outfits_count: number;
  generations_count: number;
  selections_count: number;
  assets_contributed_count: number;
}

export function AdminManagerClient() {
  const { user, loadingAuth, needsAdminSetup } = useAuth();
  const hasManagerAccess = canAccessAssetManager(user?.role);
  const canBatchUpload = canBatchUploadAssets(user?.role);
  const isAdmin = canManageUsers(user?.role);

  const [adminSection, setAdminSection] = useState<"assets" | "users">("assets");
  const [assets, setAssets] = useState<Asset[]>([]);
  const [slots, setSlots] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Admin Users & Roles state
  const [managedUsers, setManagedUsers] = useState<AdminManagedUser[]>([]);
  const [loadingUsers, setLoadingUsers] = useState(false);
  const [updatingUserId, setUpdatingUserId] = useState<string | null>(null);

  // Table filters
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [slotFilter, setSlotFilter] = useState("");
  const [showArchived, setShowArchived] = useState(false);

  // Upload mode & single upload form state
  const [uploadMode, setUploadMode] = useState<"single" | "batch">("single");
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [previewFailed, setPreviewFailed] = useState(false);
  const [form, setForm] = useState<UploadFormState>(INITIAL_UPLOAD_STATE);
  const [customUploadSlot, setCustomUploadSlot] = useState(false);
  const [targetFormat, setTargetFormat] =
    useState<ImageConversionFormatOption>("auto");
  const [uploading, setUploading] = useState(false);
  const [uploadSuccess, setUploadSuccess] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [isDraggingFile, setIsDraggingFile] = useState(false);

  // Batch ZIP upload state
  const [batchZipFile, setBatchZipFile] = useState<File | null>(null);
  const [isDraggingBatchZip, setIsDraggingBatchZip] = useState(false);
  const [batchDefaultCategory, setBatchDefaultCategory] = useState<string>("");
  const [batchDefaultSlot, setBatchDefaultSlot] = useState<string>("");
  const [batchTargetFormat, setBatchTargetFormat] =
    useState<ImageConversionFormatOption>("auto");
  const [batchImportUnmatched, setBatchImportUnmatched] = useState(false);
  const [batchUploading, setBatchUploading] = useState(false);
  const [batchError, setBatchError] = useState<string | null>(null);
  const [batchReport, setBatchReport] = useState<BatchUploadReport | null>(null);

  // Edit modal state
  const [editingAsset, setEditingAsset] = useState<Asset | null>(null);
  const [editForm, setEditForm] = useState<UploadFormState & { is_archived: boolean }>({
    ...INITIAL_UPLOAD_STATE,
    is_archived: false,
  });
  const [customEditSlot, setCustomEditSlot] = useState(false);
  const [savingEdit, setSavingEdit] = useState(false);

  // Delete confirmation state
  const [confirmPermanentId, setConfirmPermanentId] = useState<string | null>(null);
  const [actionBusyId, setActionBusyId] = useState<string | null>(null);

  // Semantic search vector index state (admin only)
  const [vectorStatus, setVectorStatus] = useState<VectorIndexStatus | null>(null);
  const [reindexingVectors, setReindexingVectors] = useState(false);
  const [reindexMessage, setReindexMessage] = useState<string | null>(null);

  const fetchAssets = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (showArchived) params.set("includeArchived", "true");
      if (categoryFilter) params.set("category", categoryFilter);
      if (slotFilter) params.set("slot", slotFilter);
      if (search.trim()) params.set("search", search.trim());

      const res = await fetch(`/api/assets?${params.toString()}`);
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to load assets");
      }
      setAssets(data.assets ?? []);
      if (data.filters?.slots) {
        setSlots(data.filters.slots);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Database error");
    } finally {
      setLoading(false);
    }
  }, [showArchived, categoryFilter, slotFilter, search]);

  const fetchUsers = useCallback(async () => {
    if (!isAdmin) return;
    setLoadingUsers(true);
    setError(null);
    try {
      const res = await fetch("/api/users", { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to load users");
      }
      setManagedUsers(data.users ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load users");
    } finally {
      setLoadingUsers(false);
    }
  }, [isAdmin]);

  useEffect(() => {
    if (!hasManagerAccess) return;
    const timer = setTimeout(() => {
      void fetchAssets();
    }, 150);
    return () => clearTimeout(timer);
  }, [fetchAssets, hasManagerAccess]);

  useEffect(() => {
    if (!isAdmin || adminSection !== "users") return;
    let cancelled = false;
    fetch("/api/users", { cache: "no-store" })
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || "Failed to load users");
        }
        if (!cancelled) {
          setManagedUsers(data.users ?? []);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Failed to load users");
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingUsers(false);
      });
    return () => {
      cancelled = true;
    };
  }, [isAdmin, adminSection]);

  const fetchVectorStatus = useCallback(async () => {
    if (!isAdmin) return;
    try {
      const res = await fetch("/api/assets/semantic-index", {
        cache: "no-store",
      });
      if (res.ok) {
        const data = await res.json();
        setVectorStatus(data.status ?? null);
      }
    } catch {
      // Non-fatal
    }
  }, [isAdmin]);

  useEffect(() => {
    if (!isAdmin) return;
    let cancelled = false;
    fetch("/api/assets/semantic-index", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!cancelled && data?.status) {
          setVectorStatus(data.status);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [isAdmin]);

  const handleRebuildVectorIndex = async (force: boolean) => {
    setReindexingVectors(true);
    setReindexMessage(null);
    setError(null);
    try {
      const res = await fetch("/api/assets/semantic-index", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ force }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Vector indexing failed");
      }
      if (data.status) {
        setVectorStatus(data.status);
      }
      setReindexMessage(
        `Indexed ${data.indexedNow} asset(s) (${data.skippedUnchanged} unchanged) in ${data.durationMs}ms via ${data.status?.activeBackend === "pgvector" ? "pgvector HNSW" : "PostgreSQL float8[]"}.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Vector indexing failed");
    } finally {
      setReindexingVectors(false);
    }
  };

  const handleUserRoleOrStatusUpdate = async (
    targetUserId: string,
    patch: { role?: UserRole; is_active?: boolean }
  ) => {
    setUpdatingUserId(targetUserId);
    setError(null);
    try {
      const res = await fetch(`/api/users/${targetUserId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to update user");
      }
      setManagedUsers((prev) =>
        prev.map((u) => (u.id === targetUserId ? { ...u, ...data.user } : u))
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update user");
    } finally {
      setUpdatingUserId(null);
    }
  };

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const handleSelectFile = (chosen: File | null) => {
    setUploadError(null);
    setUploadSuccess(null);
    if (!chosen) {
      setFile(null);
      setPreviewUrl(null);
      setPreviewFailed(false);
      return;
    }

    const isImage =
      chosen.type.startsWith("image/") ||
      IMAGE_EXTENSION_REGEX.test(chosen.name);
    if (!isImage) {
      setUploadError(
        "Please select a valid image file (PNG, JPG, WebP, AVIF, GIF, TIFF, BMP, SVG, HEIC)."
      );
      return;
    }

    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setFile(chosen);
    setPreviewUrl(URL.createObjectURL(chosen));
    setPreviewFailed(false);

    if (!form.name.trim()) {
      const autoName = chosen.name
        .replace(/\.[^/.]+$/, "")
        .replace(/[-_]+/g, " ")
        .replace(/\b\w/g, (c) => c.toUpperCase());
      setForm((prev) => ({ ...prev, name: autoName }));
    }
  };

  const handleSelectBatchZip = (chosen: File | null) => {
    setBatchError(null);
    setBatchReport(null);
    if (!chosen) {
      setBatchZipFile(null);
      return;
    }

    const isZip =
      chosen.name.toLowerCase().endsWith(".zip") ||
      chosen.type.includes("zip");
    if (!isZip) {
      setBatchError("Please select a .zip archive file.");
      return;
    }

    setBatchZipFile(chosen);
  };

  const handleDownloadSampleJson = () => {
    const blob = new Blob([JSON.stringify(SAMPLE_BATCH_JSON, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "sample-shoe.json";
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  const handleBatchSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBatchError(null);
    setBatchReport(null);

    if (!batchZipFile) {
      setBatchError("Please select a .zip file containing images and JSON files.");
      return;
    }

    setBatchUploading(true);
    try {
      const payload = new FormData();
      payload.append("file", batchZipFile);
      if (batchDefaultCategory) {
        payload.append("default_category", batchDefaultCategory);
      }
      if (batchDefaultSlot.trim()) {
        payload.append("default_slot", batchDefaultSlot.trim().toLowerCase());
      }
      payload.append(
        "import_unmatched",
        batchImportUnmatched ? "true" : "false"
      );
      payload.append("target_format", batchTargetFormat);

      const res = await fetch("/api/assets/batch", {
        method: "POST",
        body: payload,
      });
      const data = (await res.json()) as BatchUploadReport;

      if (!res.ok) {
        if (Array.isArray(data.results)) {
          setBatchReport(data);
        }
        throw new Error(data.error || "Batch ZIP upload failed");
      }

      setBatchReport(data);
      setBatchZipFile(null);
      void fetchAssets();
      void fetchVectorStatus();
    } catch (err) {
      setBatchError(
        err instanceof Error ? err.message : "Batch ZIP upload failed"
      );
    } finally {
      setBatchUploading(false);
    }
  };

  const handleCategoryChange = (nextCategory: AssetCategory) => {
    const suggestedSlots = CATEGORY_DEFAULT_SLOTS[nextCategory];
    setCustomUploadSlot(false);
    setForm((prev) => ({
      ...INITIAL_UPLOAD_STATE,
      ...prev,
      category: nextCategory,
      slot: suggestedSlots.includes(prev.slot) ? prev.slot : suggestedSlots[0],
    }));
  };

  const handleUploadSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setUploadError(null);
    setUploadSuccess(null);

    if (!file) {
      setUploadError("Please select an image file to upload.");
      return;
    }
    if (!(form.name ?? "").trim() || !(form.slot ?? "").trim()) {
      setUploadError("Asset name and slot are required.");
      return;
    }

    setUploading(true);
    try {
      const isPose = form.category === "pose";
      const isBackground = form.category === "background";
      const metadata = buildAssetMetadata(form);
      const payload = new FormData();
      payload.append("file", file);
      payload.append("name", (form.name ?? "").trim());
      payload.append("category", form.category);
      payload.append("slot", (form.slot ?? "").trim().toLowerCase());
      payload.append("style", (form.style ?? "").trim());
      payload.append("color_name", isPose ? "" : (form.color_name ?? "").trim());
      payload.append("color_hex", isPose ? "" : (form.color_hex ?? "").trim());
      payload.append(
        "material",
        isPose || isBackground ? "" : (form.material ?? "").trim()
      );
      payload.append("vibe", (form.vibe ?? "").trim());
      payload.append("tags", (form.tags ?? "").trim());
      payload.append("metadata", JSON.stringify(metadata));
      payload.append("target_format", targetFormat);

      const res = await fetch("/api/assets", {
        method: "POST",
        body: payload,
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Upload failed");
      }

      const outputBadge =
        data.asset.file_type === "image/png" ? "PNG" : "WebP";
      setUploadSuccess(
        `Uploaded "${data.asset.name}" (${data.asset.slot} · saved as ${outputBadge})`
      );
      setFile(null);
      setPreviewFailed(false);
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      setPreviewUrl(null);
      setForm((prev) => ({
        ...INITIAL_UPLOAD_STATE,
        category: prev.category,
        slot: prev.slot,
      }));
      void fetchAssets();
      void fetchVectorStatus();
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setUploading(false);
    }
  };

  const openEditModal = (asset: Asset) => {
    setEditingAsset(asset);
    const presets = CATEGORY_DEFAULT_SLOTS[asset.category] ?? [];
    setCustomEditSlot(!presets.includes(asset.slot));
    const meta = getAssetMetadata(asset);
    setEditForm({
      name: asset.name,
      category: asset.category,
      slot: asset.slot,
      style: asset.style ?? "",
      color_name: asset.color_name ?? "",
      color_hex: asset.color_hex ?? "#1c1917",
      material: asset.material ?? "",
      vibe: asset.vibe ?? "",
      tags: (asset.tags ?? []).join(", "),
      fit: meta.fit ?? "",
      details: meta.details ?? "",
      scale: meta.scale ?? "",
      placement: meta.placement ?? "",
      prop_notes: meta.prop_notes ?? "",
      setting: meta.setting ?? "",
      lighting: meta.lighting ?? "",
      depth: meta.depth ?? "",
      scene_notes: meta.scene_notes ?? "",
      framing: meta.framing ?? "",
      camera_angle: meta.camera_angle ?? "",
      gaze: meta.gaze ?? "",
      pose_notes: meta.pose_notes ?? "",
      is_archived: asset.is_archived,
    });
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingAsset) return;
    setSavingEdit(true);
    try {
      const isPose = editForm.category === "pose";
      const isBackground = editForm.category === "background";
      const metadata = buildAssetMetadata(editForm);

      const res = await fetch(`/api/assets/${editingAsset.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: editForm.name.trim(),
          category: editForm.category,
          slot: editForm.slot.trim().toLowerCase(),
          style: editForm.style.trim() || null,
          color_name: isPose ? null : editForm.color_name.trim() || null,
          color_hex: isPose ? null : editForm.color_hex.trim() || null,
          material:
            isPose || isBackground ? null : editForm.material.trim() || null,
          vibe: editForm.vibe.trim() || null,
          tags: editForm.tags,
          metadata,
          is_archived: editForm.is_archived,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Update failed");
      }
      setEditingAsset(null);
      void fetchAssets();
      void fetchVectorStatus();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Update failed");
    } finally {
      setSavingEdit(false);
    }
  };

  const handleArchiveToggle = async (asset: Asset) => {
    setActionBusyId(asset.id);
    try {
      if (asset.is_archived) {
        const res = await fetch(`/api/assets/${asset.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ is_archived: false }),
        });
        if (!res.ok) {
          const data = await res.json();
          throw new Error(data.error || "Restore failed");
        }
      } else {
        const res = await fetch(`/api/assets/${asset.id}`, {
          method: "DELETE",
        });
        if (!res.ok) {
          const data = await res.json();
          throw new Error(data.error || "Archive failed");
        }
      }
      void fetchAssets();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Action failed");
    } finally {
      setActionBusyId(null);
    }
  };

  const handlePermanentDelete = async (id: string) => {
    setActionBusyId(id);
    try {
      const res = await fetch(`/api/assets/${id}?permanent=true`, {
        method: "DELETE",
      });
      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || "Permanent delete failed");
      }
      setConfirmPermanentId(null);
      void fetchAssets();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Permanent delete failed");
    } finally {
      setActionBusyId(null);
    }
  };

  if (loadingAuth) {
    return (
      <div className="mx-auto flex h-64 max-w-[1600px] items-center justify-center text-xs text-stone-500">
        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
        Checking studio permissions...
      </div>
    );
  }

  if (!user) {
    return (
      <div className="mx-auto max-w-md px-4 py-16">
        <div className="rounded-2xl border border-stone-200 bg-white p-6 text-center shadow-2xs space-y-4">
          <Lock className="mx-auto h-10 w-10 text-stone-300" />
          <div className="space-y-1">
            <h1 className="text-base font-semibold text-stone-900">
              Sign in required
            </h1>
            <p className="text-xs text-stone-500">
              {needsAdminSetup
                ? "Claim your Main Admin account first to manage assets and roles."
                : "Sign in with an Admin or Contributor account to upload and manage studio assets."}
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
              {needsAdminSetup ? "Claim Admin" : "Sign Up"}
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (!hasManagerAccess) {
    return (
      <div className="mx-auto max-w-lg px-4 py-16">
        <div className="rounded-2xl border border-amber-200 bg-white p-6 text-center shadow-2xs space-y-4">
          <ShieldAlert className="mx-auto h-10 w-10 text-amber-600" />
          <div className="space-y-1">
            <h1 className="text-base font-semibold text-stone-900">
              Access Restricted
            </h1>
            <p className="text-xs text-stone-600">
              Your account (<strong>{user.name}</strong>) currently has the{" "}
              <span className="rounded bg-stone-100 px-1.5 py-0.5 font-semibold uppercase text-stone-800">
                {user.role}
              </span>{" "}
              role. Asset Manager access requires <strong>Admin</strong> or{" "}
              <strong>Contributor</strong> permissions.
            </p>
          </div>
          <div className="flex justify-center gap-2">
            <Link
              href="/"
              className="rounded-lg bg-stone-900 px-4 py-2 text-xs font-medium text-white hover:bg-stone-800"
            >
              Back to Outfit Builder
            </Link>
            <Link
              href="/profile"
              className="rounded-lg border border-stone-200 px-4 py-2 text-xs font-medium text-stone-700 hover:bg-stone-50"
            >
              View Profile
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[1600px] px-4 py-6 sm:px-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-semibold tracking-tight text-stone-900">
              {isAdmin ? "Admin Asset & Role Manager" : "Contributor Studio"}
            </h1>
            <span
              className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider ${
                isAdmin
                  ? "bg-amber-100 text-amber-900"
                  : "bg-sky-100 text-sky-900"
              }`}
            >
              {user.role}
            </span>
          </div>
          <p className="text-xs text-stone-500">
            {isAdmin
              ? "Manage studio assets, batch ZIP imports, permanent deletions, and user access roles."
              : "Manual single-asset upload only — upload images one by one and curate assets you contribute."}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isAdmin && (
            <>
              <div className="inline-flex rounded-lg border border-stone-200 bg-stone-100 p-0.5 text-xs font-medium">
                <button
                  type="button"
                  onClick={() => setAdminSection("assets")}
                  className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1 transition-colors ${
                    adminSection === "assets"
                      ? "bg-white text-stone-900 shadow-2xs"
                      : "text-stone-600 hover:text-stone-900"
                  }`}
                >
                  <Upload className="h-3.5 w-3.5" />
                  Assets
                </button>
                <button
                  type="button"
                  onClick={() => setAdminSection("users")}
                  className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1 transition-colors ${
                    adminSection === "users"
                      ? "bg-white text-stone-900 shadow-2xs"
                      : "text-stone-600 hover:text-stone-900"
                  }`}
                >
                  <Users className="h-3.5 w-3.5" />
                  Users &amp; Roles
                </button>
              </div>

              <Link
                href="/analytics"
                className="inline-flex items-center gap-1.5 rounded-lg border border-stone-200 bg-white px-3 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-50"
              >
                <BarChart3 className="h-3.5 w-3.5" />
                Analytics
              </Link>
            </>
          )}

          <button
            type="button"
            onClick={() =>
              adminSection === "users" && isAdmin
                ? void fetchUsers()
                : void fetchAssets()
            }
            className="inline-flex items-center gap-1.5 rounded-lg border border-stone-200 bg-white px-3 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-50"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-xs text-amber-950">
          <span className="font-semibold">Notice: </span>
          {error}
        </div>
      )}

      {isAdmin && adminSection === "users" ? (
        <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-2xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-amber-700" />
              <h2 className="text-sm font-semibold text-stone-900">
                Studio Users &amp; Role Permissions ({managedUsers.length})
              </h2>
            </div>
            <p className="text-[11px] text-stone-500">
              Assign roles: <strong>admin</strong> (full access),{" "}
              <strong>contributor</strong> (upload &amp; manage own assets), or{" "}
              <strong>user</strong> (outfit builder &amp; renders only).
            </p>
          </div>

          {loadingUsers ? (
            <div className="flex h-40 items-center justify-center text-xs text-stone-500">
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              Loading users...
            </div>
          ) : managedUsers.length === 0 ? (
            <div className="rounded-xl border border-dashed border-stone-200 py-10 text-center text-xs text-stone-500">
              No registered users yet.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-stone-200 text-[11px] uppercase tracking-wider text-stone-500">
                    <th className="py-2.5 pr-3 font-medium">User</th>
                    <th className="py-2.5 px-3 font-medium">Role</th>
                    <th className="py-2.5 px-3 font-medium">Activity &amp; Usage</th>
                    <th className="py-2.5 px-3 font-medium">Profile Interests</th>
                    <th className="py-2.5 pl-3 text-right font-medium">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {managedUsers.map((u) => {
                    const busy = updatingUserId === u.id;
                    const interestChips = [
                      ...(u.preferred_styles ?? []),
                      ...(u.preferred_vibes ?? []),
                      ...(u.preferred_colors ?? []),
                      ...(u.preferred_materials ?? []),
                    ].slice(0, 5);

                    return (
                      <tr key={u.id} className={!u.is_active ? "opacity-60" : ""}>
                        <td className="py-3 pr-3">
                          <div className="flex items-center gap-2.5">
                            <span
                              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-semibold text-white"
                              style={{
                                backgroundColor: u.avatar_color || "#1c1917",
                              }}
                            >
                              {u.name.slice(0, 1).toUpperCase()}
                            </span>
                            <div>
                              <p className="font-semibold text-stone-900">
                                {u.name}
                                {u.id === user.id && (
                                  <span className="ml-1.5 rounded bg-stone-100 px-1.5 py-0.5 text-[10px] font-medium text-stone-600">
                                    You
                                  </span>
                                )}
                              </p>
                              <p className="text-[11px] text-stone-500">
                                {u.email}
                              </p>
                            </div>
                          </div>
                        </td>

                        <td className="py-3 px-3">
                          <select
                            value={u.role}
                            disabled={busy}
                            onChange={(e) =>
                              void handleUserRoleOrStatusUpdate(u.id, {
                                role: e.target.value as UserRole,
                              })
                            }
                            aria-label={`Role for ${u.email}`}
                            className="rounded-lg border border-stone-200 bg-stone-50 px-2.5 py-1 text-xs font-medium capitalize text-stone-900 focus:border-stone-400 focus:outline-none disabled:opacity-50"
                          >
                            {USER_ROLES.map((r) => (
                              <option key={r} value={r}>
                                {r}
                              </option>
                            ))}
                          </select>
                        </td>

                        <td className="py-3 px-3 text-[11px] text-stone-600">
                          <div className="flex flex-wrap gap-1.5">
                            <span className="rounded bg-stone-100 px-1.5 py-0.5">
                              {u.selections_count} picks
                            </span>
                            <span className="rounded bg-stone-100 px-1.5 py-0.5">
                              {u.outfits_count} outfits
                            </span>
                            <span className="rounded bg-stone-100 px-1.5 py-0.5">
                              {u.generations_count} renders
                            </span>
                            <span className="rounded bg-stone-100 px-1.5 py-0.5">
                              {u.assets_contributed_count} uploads
                            </span>
                          </div>
                        </td>

                        <td className="py-3 px-3 max-w-[240px]">
                          {interestChips.length === 0 ? (
                            <span className="text-[11px] text-stone-400">
                              No explicit tags set
                            </span>
                          ) : (
                            <div className="flex flex-wrap gap-1">
                              {interestChips.map((tag, idx) => (
                                <span
                                  key={`${u.id}-${tag}-${idx}`}
                                  className="rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-medium text-amber-900 border border-amber-200/70"
                                >
                                  {tag}
                                </span>
                              ))}
                            </div>
                          )}
                        </td>

                        <td className="py-3 pl-3 text-right">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() =>
                              void handleUserRoleOrStatusUpdate(u.id, {
                                is_active: !u.is_active,
                              })
                            }
                            className={`rounded-full px-2.5 py-1 text-[10px] font-semibold border transition-colors ${
                              u.is_active
                                ? "border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100"
                                : "border-red-200 bg-red-50 text-red-700 hover:bg-red-100"
                            }`}
                          >
                            {u.is_active ? "Active" : "Suspended"}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      ) : (
      <div className="space-y-4">
        {isAdmin && vectorStatus && (
          <section className="rounded-2xl border border-stone-200 bg-white px-5 py-3.5 shadow-2xs flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-0.5">
              <div className="flex flex-wrap items-center gap-2">
                <Database className="h-4 w-4 text-stone-700" />
                <h2 className="text-xs font-semibold text-stone-900">
                  Semantic Search Vector Index
                </h2>
                <span
                  className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                    vectorStatus.pgvectorEnabled
                      ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                      : "border-amber-200 bg-amber-50 text-amber-800"
                  }`}
                >
                  {vectorStatus.pgvectorEnabled
                    ? "pgvector HNSW Active"
                    : "PG Vector Array (pgvector-ready)"}
                </span>
                <span className="rounded bg-stone-100 px-2 py-0.5 font-mono text-[10px] text-stone-700">
                  {vectorStatus.indexedAssetsCount}/{vectorStatus.totalActiveAssets} indexed ·{" "}
                  {vectorStatus.embeddingModel} ({vectorStatus.embeddingDim}d)
                </span>
              </div>
              {reindexMessage ? (
                <p className="text-[11px] text-emerald-700">{reindexMessage}</p>
              ) : !vectorStatus.pgvectorEnabled ? (
                <p className="text-[11px] text-stone-500">
                  Vectors are stored in PostgreSQL (<code>asset_embeddings</code>). Install the{" "}
                  <code>vector</code> extension on PostgreSQL 17 to switch queries automatically to native HNSW <code>&lt;=&gt;</code> indexing.
                </p>
              ) : null}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={reindexingVectors}
                onClick={() => void handleRebuildVectorIndex(false)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-stone-200 bg-stone-50 px-3 py-1.5 text-xs font-medium text-stone-800 hover:bg-stone-100 disabled:opacity-50"
              >
                {reindexingVectors ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <RefreshCw className="h-3.5 w-3.5" />
                )}
                Sync Missing ({vectorStatus.staleOrMissingCount})
              </button>
              <button
                type="button"
                disabled={reindexingVectors}
                onClick={() => void handleRebuildVectorIndex(true)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-stone-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-stone-800 disabled:opacity-50"
              >
                Rebuild All
              </button>
            </div>
          </section>
        )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
        {/* LEFT: Upload New Asset / Batch ZIP Form */}
        <section className="lg:col-span-4 rounded-2xl border border-stone-200 bg-white p-5 shadow-2xs space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              {canBatchUpload && uploadMode === "batch" ? (
                <FileArchive className="h-4 w-4 text-stone-700" />
              ) : (
                <Upload className="h-4 w-4 text-stone-700" />
              )}
              <h2 className="text-sm font-semibold text-stone-900">
                {canBatchUpload && uploadMode === "batch"
                  ? "Batch ZIP Upload"
                  : "Upload New Asset"}
              </h2>
            </div>

            {canBatchUpload ? (
              <div className="inline-flex rounded-lg border border-stone-200 bg-stone-100 p-0.5 text-[11px] font-medium">
                <button
                  type="button"
                  onClick={() => setUploadMode("single")}
                  className={`rounded-md px-2.5 py-1 transition-colors ${
                    uploadMode === "single"
                      ? "bg-white text-stone-900 shadow-2xs"
                      : "text-stone-600 hover:text-stone-900"
                  }`}
                >
                  Single
                </button>
                <button
                  type="button"
                  onClick={() => setUploadMode("batch")}
                  className={`rounded-md px-2.5 py-1 transition-colors ${
                    uploadMode === "batch"
                      ? "bg-white text-stone-900 shadow-2xs"
                      : "text-stone-600 hover:text-stone-900"
                  }`}
                >
                  Batch ZIP
                </button>
              </div>
            ) : (
              <span className="rounded-md bg-sky-50 px-2 py-0.5 text-[10px] font-medium text-sky-900 border border-sky-200">
                Manual 1-by-1 only
              </span>
            )}
          </div>

          {!canBatchUpload || uploadMode === "single" ? (
          <form onSubmit={handleUploadSubmit} className="space-y-3.5">
            {/* File Dropzone */}
            <label
              onDragOver={(e) => {
                e.preventDefault();
                setIsDraggingFile(true);
              }}
              onDragLeave={() => setIsDraggingFile(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDraggingFile(false);
                const dropped = e.dataTransfer.files?.[0] ?? null;
                handleSelectFile(dropped);
              }}
              className={`flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed p-4 text-center transition-colors ${
                isDraggingFile
                  ? "border-stone-900 bg-stone-100"
                  : "border-stone-300 bg-stone-50/70 hover:border-stone-400"
              }`}
            >
              <input
                type="file"
                accept="image/*"
                onChange={(e) => handleSelectFile(e.target.files?.[0] ?? null)}
                className="hidden"
              />
              {previewUrl ? (
                <span className="block space-y-2">
                  <span className="mx-auto flex h-32 w-32 items-center justify-center overflow-hidden rounded-lg border border-stone-200 bg-studio-checker">
                    {previewFailed ? (
                      <span className="px-2 text-[10px] font-medium text-stone-600">
                        Ready to convert server-side
                      </span>
                    ) : (
                      <img
                        src={previewUrl}
                        alt="Upload preview"
                        onError={() => setPreviewFailed(true)}
                        className="h-full w-full object-contain p-1.5"
                      />
                    )}
                  </span>
                  <span className="block text-[11px] font-medium text-stone-700 truncate max-w-[220px]">
                    {file?.name}
                  </span>
                  <span className="block text-[10px] text-stone-400">
                    Click or drop to replace
                  </span>
                </span>
              ) : (
                <span className="block py-4 space-y-1.5">
                  <ImagePlus className="mx-auto h-7 w-7 text-stone-400" />
                  <span className="block text-xs font-medium text-stone-700">
                    Drop any image here, or click to browse
                  </span>
                  <span className="block text-[11px] text-stone-400">
                    JPG, PNG, WebP, AVIF, GIF, TIFF, BMP, SVG accepted
                  </span>
                </span>
              )}
            </label>

            <div>
              <label className="block text-[11px] font-medium text-stone-700 mb-1">
                Name *
              </label>
              <input
                type="text"
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder={NAME_PLACEHOLDERS[form.category]}
                className="w-full rounded-lg border border-stone-200 bg-stone-50 px-3 py-1.5 text-xs text-stone-900 focus:border-stone-400 focus:bg-white focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] font-medium text-stone-700 mb-1">
                  Category *
                </label>
                <select
                  value={form.category}
                  onChange={(e) =>
                    handleCategoryChange(e.target.value as AssetCategory)
                  }
                  className="w-full rounded-lg border border-stone-200 bg-stone-50 px-2.5 py-1.5 text-xs capitalize text-stone-900 focus:border-stone-400 focus:outline-none"
                >
                  {ASSET_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-stone-700 mb-1">
                  Slot *
                </label>
                <select
                  value={customUploadSlot ? "__custom__" : form.slot}
                  onChange={(e) => {
                    const val = e.target.value;
                    if (val === "__custom__") {
                      setCustomUploadSlot(true);
                      setForm({ ...form, slot: "" });
                    } else {
                      setCustomUploadSlot(false);
                      setForm({ ...form, slot: val });
                    }
                  }}
                  className="w-full rounded-lg border border-stone-200 bg-stone-50 px-2.5 py-1.5 text-xs capitalize text-stone-900 focus:border-stone-400 focus:outline-none"
                >
                  {(CATEGORY_DEFAULT_SLOTS[form.category] ?? []).map((slot) => (
                    <option key={slot} value={slot}>
                      {slot}
                    </option>
                  ))}
                  <option value="__custom__">+ Custom slot...</option>
                </select>
                {customUploadSlot && (
                  <input
                    type="text"
                    required
                    value={form.slot}
                    onChange={(e) => setForm({ ...form, slot: e.target.value })}
                    placeholder="Enter custom slot name"
                    className="mt-1.5 w-full rounded-lg border border-stone-200 bg-stone-50 px-2.5 py-1.5 text-xs text-stone-900 focus:border-stone-400 focus:bg-white focus:outline-none"
                  />
                )}
              </div>
            </div>

            <FormatConverterSelector
              value={targetFormat}
              onChange={setTargetFormat}
              autoMime={getPreferredImageMimeForAsset(form.category, form.slot)}
            />

            <AssetMetadataFields state={form} onChange={setForm} />

            <div>
              <label className="block text-[11px] font-medium text-stone-700 mb-1">
                Tags (comma-separated)
              </label>
              <input
                type="text"
                value={form.tags}
                onChange={(e) => setForm({ ...form, tags: e.target.value })}
                placeholder={TAG_PLACEHOLDERS[form.category]}
                className="w-full rounded-lg border border-stone-200 bg-stone-50 px-3 py-1.5 text-xs text-stone-900 focus:border-stone-400 focus:bg-white focus:outline-none"
              />
            </div>

            {uploadError && (
              <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                {uploadError}
              </p>
            )}
            {uploadSuccess && (
              <p className="flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                {uploadSuccess}
              </p>
            )}

            <button
              type="submit"
              disabled={uploading}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-stone-900 px-4 py-2 text-xs font-medium text-white hover:bg-stone-800 disabled:opacity-50"
            >
              {uploading ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Converting &amp; Saving...
                </>
              ) : (
                <>
                  <Upload className="h-3.5 w-3.5" />
                  Save Asset to Library
                </>
              )}
            </button>
          </form>
          ) : (
          <form onSubmit={handleBatchSubmit} className="space-y-3.5">
            <label
              onDragOver={(e) => {
                e.preventDefault();
                setIsDraggingBatchZip(true);
              }}
              onDragLeave={() => setIsDraggingBatchZip(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDraggingBatchZip(false);
                const dropped = e.dataTransfer.files?.[0] ?? null;
                handleSelectBatchZip(dropped);
              }}
              className={`flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed p-4 text-center transition-colors ${
                isDraggingBatchZip
                  ? "border-stone-900 bg-stone-100"
                  : "border-stone-300 bg-stone-50/70 hover:border-stone-400"
              }`}
            >
              <input
                type="file"
                accept=".zip,application/zip,application/x-zip-compressed"
                onChange={(e) =>
                  handleSelectBatchZip(e.target.files?.[0] ?? null)
                }
                className="hidden"
              />
              {batchZipFile ? (
                <span className="block py-2 space-y-1">
                  <FileArchive className="mx-auto h-7 w-7 text-stone-700" />
                  <span className="block text-xs font-medium text-stone-900 truncate max-w-[240px]">
                    {batchZipFile.name}
                  </span>
                  <span className="block text-[11px] text-stone-500">
                    {(batchZipFile.size / 1024).toFixed(1)} KB · Click or drop to replace
                  </span>
                </span>
              ) : (
                <span className="block py-4 space-y-1.5">
                  <FileArchive className="mx-auto h-7 w-7 text-stone-400" />
                  <span className="block text-xs font-medium text-stone-700">
                    Drop .zip batch archive here, or click to browse
                  </span>
                  <span className="block text-[11px] text-stone-400">
                    Pair images (e.g. heel-01.jpg) with matching .json (heel-01.json)
                  </span>
                </span>
              )}
            </label>

            <div className="rounded-xl border border-stone-200 bg-stone-50 p-3 space-y-2 text-[11px] text-stone-600">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-stone-800">
                  ZIP Pairing Convention
                </span>
                <button
                  type="button"
                  onClick={handleDownloadSampleJson}
                  className="inline-flex items-center gap-1 rounded border border-stone-300 bg-white px-2 py-0.5 text-[10px] font-medium text-stone-700 hover:bg-stone-100"
                >
                  <Download className="h-3 w-3" />
                  Sample JSON
                </button>
              </div>
              <pre className="overflow-x-auto rounded bg-white p-2 font-mono text-[10px] text-stone-700 border border-stone-200">{`shoes-batch.zip/
  stiletto-red.jpg
  stiletto-red.json   # category, slot, color_name...
  mule-black.webp
  mule-black.json`}</pre>
              <p className="text-[10px] text-stone-500">
                Any image format is auto-converted to PNG or WebP per each
                asset&apos;s category and slot.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] font-medium text-stone-700 mb-1">
                  Fallback Category (optional)
                </label>
                <select
                  value={batchDefaultCategory}
                  onChange={(e) => {
                    const cat = e.target.value;
                    setBatchDefaultCategory(cat);
                    if (!cat) {
                      setBatchDefaultSlot("");
                    } else {
                      const defaults =
                        CATEGORY_DEFAULT_SLOTS[cat as AssetCategory] ?? [];
                      setBatchDefaultSlot(defaults[0] ?? "");
                    }
                  }}
                  className={INPUT_CLASS}
                >
                  <option value="">Require in JSON</option>
                  {ASSET_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-stone-700 mb-1">
                  Fallback Slot (optional)
                </label>
                {batchDefaultCategory ? (
                  <select
                    value={batchDefaultSlot}
                    onChange={(e) => setBatchDefaultSlot(e.target.value)}
                    className={INPUT_CLASS}
                  >
                    {(
                      CATEGORY_DEFAULT_SLOTS[
                        batchDefaultCategory as AssetCategory
                      ] ?? []
                    ).map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    type="text"
                    value={batchDefaultSlot}
                    onChange={(e) => setBatchDefaultSlot(e.target.value)}
                    placeholder="e.g., shoes"
                    className={INPUT_CLASS}
                  />
                )}
              </div>
            </div>

            <FormatConverterSelector
              value={batchTargetFormat}
              onChange={setBatchTargetFormat}
              batchMode
            />

            <label className="flex cursor-pointer items-start gap-2 text-[11px] text-stone-700">
              <input
                type="checkbox"
                checked={batchImportUnmatched}
                onChange={(e) => setBatchImportUnmatched(e.target.checked)}
                className="mt-0.5 rounded border-stone-300 text-stone-900"
              />
              <span>
                Import images without a matching <code>.json</code> file using the
                fallback category/slot and filename as the asset name.
              </span>
            </label>

            {batchError && (
              <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                {batchError}
              </p>
            )}

            {batchReport && (
              <div className="rounded-xl border border-stone-200 bg-stone-50 p-3 space-y-2">
                <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-medium">
                  <span className="rounded bg-emerald-100 px-2 py-0.5 text-emerald-900">
                    Imported: {batchReport.importedCount}
                  </span>
                  {batchReport.failedCount > 0 && (
                    <span className="rounded bg-red-100 px-2 py-0.5 text-red-800">
                      Failed: {batchReport.failedCount}
                    </span>
                  )}
                  {batchReport.skippedCount > 0 && (
                    <span className="rounded bg-amber-100 px-2 py-0.5 text-amber-900">
                      Skipped: {batchReport.skippedCount}
                    </span>
                  )}
                  {batchReport.orphanJsonFiles.length > 0 && (
                    <span className="rounded bg-stone-200 px-2 py-0.5 text-stone-700">
                      Unpaired JSONs: {batchReport.orphanJsonFiles.length}
                    </span>
                  )}
                </div>

                {batchReport.results.length > 0 && (
                  <ul className="max-h-44 overflow-y-auto space-y-1 text-[11px]">
                    {batchReport.results.map((item) => (
                      <li
                        key={item.file}
                        className="flex items-start justify-between gap-2 rounded border border-stone-200 bg-white px-2 py-1"
                      >
                        <div className="min-w-0">
                          <p className="truncate font-medium text-stone-800">
                            {item.file}
                          </p>
                          {item.error && (
                            <p className="text-[10px] text-red-600">
                              {item.error}
                            </p>
                          )}
                        </div>
                        {item.status === "imported" ? (
                          <span className="shrink-0 rounded bg-emerald-50 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-emerald-800">
                            {item.outputFileType === "image/png" ? "PNG" : "WEBP"}
                          </span>
                        ) : (
                          <span className="shrink-0 rounded bg-stone-100 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-stone-600">
                            {item.status}
                          </span>
                        )}
                      </li>
                    ))}
                  </ul>
                )}

                {batchReport.orphanJsonFiles.length > 0 && (
                  <p className="text-[10px] text-amber-800">
                    Unpaired JSON files: {batchReport.orphanJsonFiles.join(", ")}
                  </p>
                )}
              </div>
            )}

            <button
              type="submit"
              disabled={batchUploading || !batchZipFile}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-stone-900 px-4 py-2 text-xs font-medium text-white hover:bg-stone-800 disabled:opacity-50"
            >
              {batchUploading ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Importing Batch ZIP...
                </>
              ) : (
                <>
                  <FileArchive className="h-3.5 w-3.5" />
                  Upload &amp; Process Batch ZIP
                </>
              )}
            </button>
          </form>
          )}
        </section>

        {/* RIGHT: Searchable, Filterable Assets Table */}
        <section className="lg:col-span-8 rounded-2xl border border-stone-200 bg-white p-5 shadow-2xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-sm font-semibold text-stone-900">
              Asset Inventory ({assets.length})
            </h2>

            <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-stone-600">
              <input
                type="checkbox"
                checked={showArchived}
                onChange={(e) => setShowArchived(e.target.checked)}
                className="rounded border-stone-300 text-stone-900 focus:ring-stone-900"
              />
              Show Archived
            </label>
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-4">
            <div className="relative sm:col-span-2">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-stone-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search assets, tags, materials..."
                className="w-full rounded-lg border border-stone-200 bg-stone-50 py-1.5 pl-8 pr-3 text-xs text-stone-900 focus:border-stone-400 focus:bg-white focus:outline-none"
              />
            </div>

            <select
              value={categoryFilter}
              onChange={(e) => {
                setCategoryFilter(e.target.value);
                setSlotFilter("");
              }}
              className="rounded-lg border border-stone-200 bg-stone-50 px-2.5 py-1.5 text-xs capitalize text-stone-800 focus:border-stone-400 focus:outline-none"
            >
              <option value="">All Categories</option>
              {ASSET_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>

            <select
              value={slotFilter}
              onChange={(e) => setSlotFilter(e.target.value)}
              className="rounded-lg border border-stone-200 bg-stone-50 px-2.5 py-1.5 text-xs capitalize text-stone-800 focus:border-stone-400 focus:outline-none"
            >
              <option value="">All Slots</option>
              {Array.from(
                new Set([
                  ...(categoryFilter
                    ? CATEGORY_DEFAULT_SLOTS[categoryFilter as AssetCategory] ?? []
                    : ALL_SLOTS),
                  ...slots,
                ])
              ).map((slot) => (
                <option key={slot} value={slot}>
                  {slot}
                </option>
              ))}
            </select>
          </div>

          {loading ? (
            <div className="flex h-48 items-center justify-center text-xs text-stone-500">
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              Loading assets...
            </div>
          ) : assets.length === 0 ? (
            <div className="rounded-xl border border-dashed border-stone-200 py-12 text-center text-xs text-stone-500">
              No assets match your current filters.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-stone-200 text-[11px] uppercase tracking-wider text-stone-500">
                    <th className="py-2.5 pr-3 font-medium">Asset</th>
                    <th className="py-2.5 px-3 font-medium">Category / Slot</th>
                    <th className="py-2.5 px-3 font-medium">Color / Framing</th>
                    <th className="py-2.5 px-3 font-medium">Attributes</th>
                    <th className="py-2.5 px-3 font-medium">Status</th>
                    <th className="py-2.5 pl-3 text-right font-medium">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {assets.map((asset) => {
                    const busy = actionBusyId === asset.id;
                    const display = getAssetDisplayInfo(asset);
                    const attributeItems = [
                      ...display.badges,
                      asset.vibe,
                      display.notes,
                    ].filter(Boolean);
                    return (
                      <tr
                        key={asset.id}
                        className={
                          asset.is_archived ? "bg-stone-50/70 opacity-75" : ""
                        }
                      >
                        <td className="py-3 pr-3">
                          <div className="flex items-center gap-3">
                            <div className="h-12 w-12 shrink-0 overflow-hidden rounded-lg border border-stone-200 bg-studio-checker">
                              <img
                                src={asset.image_url}
                                alt={asset.name}
                                className="h-full w-full object-contain p-1"
                              />
                            </div>
                            <div className="min-w-0">
                              <p className="font-semibold text-stone-900 truncate max-w-[200px]">
                                {asset.name}
                              </p>
                              {asset.tags?.length > 0 && (
                                <p className="text-[11px] text-stone-400 truncate max-w-[200px]">
                                  {asset.tags.join(", ")}
                                </p>
                              )}
                              {asset.creator_name && (
                                <p className="text-[10px] text-stone-500 truncate max-w-[200px]">
                                  by {asset.creator_name}
                                </p>
                              )}
                            </div>
                          </div>
                        </td>

                        <td className="py-3 px-3">
                          <span className="capitalize text-stone-700 font-medium">
                            {asset.category}
                          </span>
                          <span className="ml-1.5 rounded bg-stone-100 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-stone-700">
                            {asset.slot}
                          </span>
                          <span
                            className={`ml-1 rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase ${
                              asset.file_type === "image/png"
                                ? "bg-sky-50 text-sky-800"
                                : "bg-stone-100 text-stone-500"
                            }`}
                          >
                            {asset.file_type === "image/png" ? "PNG" : "WEBP"}
                          </span>
                        </td>

                        <td className="py-3 px-3">
                          {display.showColorSwatch ? (
                            <div className="flex items-center gap-1.5">
                              <span
                                className="h-3.5 w-3.5 rounded-full border border-stone-300 shrink-0"
                                style={{
                                  backgroundColor: asset.color_hex || "#000000",
                                }}
                              />
                              <span className="text-stone-700">
                                {display.primaryColumn}
                              </span>
                            </div>
                          ) : (
                            <span className="text-stone-700">
                              {display.primaryColumn}
                            </span>
                          )}
                        </td>

                        <td className="py-3 px-3 text-stone-600 max-w-[260px]">
                          <span className="line-clamp-2">
                            {attributeItems.join(" · ") || "—"}
                          </span>
                        </td>

                        <td className="py-3 px-3">
                          {asset.is_archived ? (
                            <span className="rounded-full bg-stone-200 px-2 py-0.5 text-[10px] font-medium text-stone-700">
                              Archived
                            </span>
                          ) : (
                            <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-medium text-emerald-800">
                              Active
                            </span>
                          )}
                        </td>

                        <td className="py-3 pl-3 text-right">
                          <div className="inline-flex items-center gap-1">
                            {canEditAssetRecord(user, asset) ? (
                              <>
                                <button
                                  type="button"
                                  onClick={() => openEditModal(asset)}
                                  className="rounded-md p-1.5 text-stone-500 hover:bg-stone-100 hover:text-stone-900"
                                  title="Edit metadata"
                                >
                                  <Edit3 className="h-3.5 w-3.5" />
                                </button>

                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => void handleArchiveToggle(asset)}
                                  className="rounded-md p-1.5 text-stone-500 hover:bg-stone-100 hover:text-stone-900 disabled:opacity-40"
                                  title={
                                    asset.is_archived
                                      ? "Restore asset"
                                      : "Archive asset"
                                  }
                                >
                                  {asset.is_archived ? (
                                    <ArchiveRestore className="h-3.5 w-3.5" />
                                  ) : (
                                    <Archive className="h-3.5 w-3.5" />
                                  )}
                                </button>
                              </>
                            ) : (
                              <span className="rounded bg-stone-100 px-1.5 py-0.5 text-[10px] text-stone-400">
                                View only
                              </span>
                            )}

                            {canPermanentlyDeleteAsset(user.role) &&
                              (confirmPermanentId === asset.id ? (
                                <div className="inline-flex items-center gap-1 rounded-md bg-red-50 px-1.5 py-0.5 border border-red-200">
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() =>
                                      void handlePermanentDelete(asset.id)
                                    }
                                    className="text-[10px] font-semibold text-red-700 hover:underline"
                                  >
                                    Confirm
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmPermanentId(null)}
                                    className="text-[10px] text-stone-500 hover:text-stone-800"
                                  >
                                    Cancel
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setConfirmPermanentId(asset.id)}
                                  className="rounded-md p-1.5 text-stone-400 hover:bg-red-50 hover:text-red-600"
                                  title="Permanently delete DB record and local file"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              ))}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
      </div>
      )}

      {/* Edit Metadata Modal */}
      {editingAsset && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-xs">
          <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl border border-stone-200 bg-white p-5 shadow-xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-stone-900">
                Edit Asset Metadata
              </h3>
              <button
                type="button"
                onClick={() => setEditingAsset(null)}
                className="rounded-lg p-1 text-stone-400 hover:bg-stone-100 hover:text-stone-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="space-y-3">
              <div>
                <label className="block text-[11px] font-medium text-stone-700 mb-1">
                  Name *
                </label>
                <input
                  type="text"
                  required
                  value={editForm.name}
                  onChange={(e) =>
                    setEditForm({ ...editForm, name: e.target.value })
                  }
                  placeholder={NAME_PLACEHOLDERS[editForm.category]}
                  className="w-full rounded-lg border border-stone-200 bg-stone-50 px-3 py-1.5 text-xs text-stone-900 focus:border-stone-400 focus:bg-white focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-medium text-stone-700 mb-1">
                    Category
                  </label>
                  <select
                    value={editForm.category}
                    onChange={(e) => {
                      const nextCategory = e.target.value as AssetCategory;
                      const suggested = CATEGORY_DEFAULT_SLOTS[nextCategory] ?? [];
                      setCustomEditSlot(false);
                      setEditForm({
                        ...editForm,
                        category: nextCategory,
                        slot: suggested.includes(editForm.slot)
                          ? editForm.slot
                          : suggested[0] ?? editForm.slot,
                      });
                    }}
                    className="w-full rounded-lg border border-stone-200 bg-stone-50 px-2.5 py-1.5 text-xs capitalize text-stone-900 focus:border-stone-400 focus:outline-none"
                  >
                    {ASSET_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-stone-700 mb-1">
                    Slot
                  </label>
                  <select
                    value={customEditSlot ? "__custom__" : editForm.slot}
                    onChange={(e) => {
                      const val = e.target.value;
                      if (val === "__custom__") {
                        setCustomEditSlot(true);
                        setEditForm({ ...editForm, slot: "" });
                      } else {
                        setCustomEditSlot(false);
                        setEditForm({ ...editForm, slot: val });
                      }
                    }}
                    className="w-full rounded-lg border border-stone-200 bg-stone-50 px-2.5 py-1.5 text-xs capitalize text-stone-900 focus:border-stone-400 focus:outline-none"
                  >
                    {(CATEGORY_DEFAULT_SLOTS[editForm.category] ?? []).map(
                      (slot) => (
                        <option key={slot} value={slot}>
                          {slot}
                        </option>
                      )
                    )}
                    <option value="__custom__">+ Custom slot...</option>
                  </select>
                  {customEditSlot && (
                    <input
                      type="text"
                      required
                      value={editForm.slot}
                      onChange={(e) =>
                        setEditForm({ ...editForm, slot: e.target.value })
                      }
                      placeholder="Enter custom slot name"
                      className="mt-1.5 w-full rounded-lg border border-stone-200 bg-stone-50 px-2.5 py-1.5 text-xs text-stone-900 focus:border-stone-400 focus:outline-none"
                    />
                  )}
                </div>
              </div>

              <AssetMetadataFields state={editForm} onChange={setEditForm} />

              <div>
                <label className="block text-[11px] font-medium text-stone-700 mb-1">
                  Tags (comma-separated)
                </label>
                <input
                  type="text"
                  value={editForm.tags}
                  onChange={(e) =>
                    setEditForm({ ...editForm, tags: e.target.value })
                  }
                  placeholder={TAG_PLACEHOLDERS[editForm.category]}
                  className="w-full rounded-lg border border-stone-200 bg-stone-50 px-3 py-1.5 text-xs text-stone-900"
                />
              </div>

              <label className="inline-flex items-center gap-2 text-xs text-stone-700">
                <input
                  type="checkbox"
                  checked={editForm.is_archived}
                  onChange={(e) =>
                    setEditForm({ ...editForm, is_archived: e.target.checked })
                  }
                  className="rounded border-stone-300 text-stone-900"
                />
                Archived (hidden from Outfit Builder)
              </label>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingAsset(null)}
                  className="rounded-lg border border-stone-200 px-3 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingEdit}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-stone-900 px-4 py-1.5 text-xs font-medium text-white hover:bg-stone-800 disabled:opacity-50"
                >
                  {savingEdit && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
