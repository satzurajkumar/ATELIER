import crypto from "node:crypto";
import path from "node:path";
import { fetchWithTimeout } from "./ai-providers/fetch-timeout";
import { getAssetMetadata, type Asset } from "./types";

export const EMBEDDING_DIM = 384;
export const LOCAL_EMBEDDING_MODEL = "Xenova/all-MiniLM-L6-v2";

export type EmbeddingProviderKind = "local" | "gemini" | "openai";

export interface EmbeddingConfig {
  provider: EmbeddingProviderKind;
  model: string;
  dim: number;
}

export interface GeneratedEmbedding {
  vector: number[];
  provider: EmbeddingProviderKind;
  model: string;
  dim: number;
}

type FeatureExtractionFn = (
  text: string,
  options: { pooling: "mean"; normalize: boolean }
) => Promise<{ data: Float32Array | number[] }>;

const globalForEmbeddings = globalThis as unknown as {
  __atelierMiniLmExtractorPromise?: Promise<FeatureExtractionFn>;
};

export function getActiveEmbeddingConfig(): EmbeddingConfig {
  const configured = (
    process.env.EMBEDDING_PROVIDER?.trim().toLowerCase() || "local"
  ) as EmbeddingProviderKind | "auto";

  if (configured === "openai" && process.env.OPENAI_API_KEY?.trim()) {
    return {
      provider: "openai",
      model: "text-embedding-3-small",
      dim: EMBEDDING_DIM,
    };
  }

  if (configured === "gemini" && process.env.GEMINI_API_KEY?.trim()) {
    return {
      provider: "gemini",
      model: "gemini-embedding-001",
      dim: EMBEDDING_DIM,
    };
  }

  if (configured === "auto") {
    if (process.env.OPENAI_API_KEY?.trim()) {
      return {
        provider: "openai",
        model: "text-embedding-3-small",
        dim: EMBEDDING_DIM,
      };
    }
    if (process.env.GEMINI_API_KEY?.trim()) {
      return {
        provider: "gemini",
        model: "gemini-embedding-001",
        dim: EMBEDDING_DIM,
      };
    }
  }

  return {
    provider: "local",
    model: LOCAL_EMBEDDING_MODEL,
    dim: EMBEDDING_DIM,
  };
}

export function normalizeVector(values: number[]): number[] {
  let normSq = 0;
  for (let i = 0; i < values.length; i++) {
    normSq += values[i] * values[i];
  }
  if (normSq === 0) return values.slice();
  const invNorm = 1 / Math.sqrt(normSq);
  const out = new Array<number>(values.length);
  for (let i = 0; i < values.length; i++) {
    out[i] = values[i] * invNorm;
  }
  return out;
}

export function cosineSimilarityNormalized(a: number[], b: number[]): number {
  const len = Math.min(a.length, b.length);
  if (len === 0) return 0;
  let dot = 0;
  for (let i = 0; i < len; i++) {
    dot += a[i] * b[i];
  }
  if (!Number.isFinite(dot)) return 0;
  return Math.max(-1, Math.min(1, dot));
}

export function toPgVectorLiteral(vec: number[]): string {
  return `[${vec.map((v) => Number(v.toFixed(6))).join(",")}]`;
}

/**
 * Builds the rich descriptive text document indexed for each asset, plus a
 * SHA-256 content hash so unchanged assets never need redundant re-embedding.
 */
export function buildAssetEmbeddingDocument(asset: Asset): {
  text: string;
  contentHash: string;
} {
  const meta = getAssetMetadata(asset);
  const isPose = asset.category === "pose";
  const isBackground = asset.category === "background";

  const structuredPairs: string[] = [];
  const addField = (label: string, val: string | null | undefined) => {
    const cleaned = typeof val === "string" ? val.trim() : "";
    if (cleaned) {
      structuredPairs.push(`${label}: ${cleaned}`);
    }
  };

  addField("Title", asset.name);
  addField("Category", asset.category);
  addField("Slot", asset.slot);
  if (!isPose) {
    addField("Color", asset.color_name);
  }
  if (!isPose && !isBackground) {
    addField("Material", asset.material);
  }
  addField("Style", asset.style);
  addField("Vibe", asset.vibe);

  addField("Fit", meta.fit);
  addField("Scale", meta.scale);
  addField("Placement", meta.placement);
  addField("Details", meta.details);
  addField("Setting", meta.setting);
  addField("Lighting", meta.lighting);
  addField("Depth", meta.depth);
  addField("Framing", meta.framing);
  addField("Camera angle", meta.camera_angle);
  addField("Gaze", meta.gaze);
  addField("Notes", meta.pose_notes || meta.scene_notes || meta.prop_notes);

  if (Array.isArray(asset.tags) && asset.tags.length > 0) {
    structuredPairs.push(`Tags: ${asset.tags.join(", ")}`);
  }

  // Include any extra JSON metadata attributes (e.g. season, occasion, brand)
  const knownKeys = new Set([
    "fit",
    "details",
    "scale",
    "placement",
    "setting",
    "lighting",
    "depth",
    "scene_notes",
    "prop_notes",
    "framing",
    "camera_angle",
    "gaze",
    "pose_notes",
  ]);
  for (const [k, v] of Object.entries(asset.metadata ?? {})) {
    if (knownKeys.has(k)) continue;
    if (typeof v === "string" && v.trim()) {
      structuredPairs.push(`${k.replace(/[_-]+/g, " ")}: ${v.trim()}`);
    } else if (Array.isArray(v) && v.length > 0) {
      const strs = v.map((item) => String(item).trim()).filter(Boolean);
      if (strs.length > 0) {
        structuredPairs.push(`${k.replace(/[_-]+/g, " ")}: ${strs.join(", ")}`);
      }
    }
  }

  const text = structuredPairs.join(". ");
  const contentHash = crypto.createHash("sha256").update(text).digest("hex");
  return { text, contentHash };
}

async function getLocalExtractor(): Promise<FeatureExtractionFn> {
  if (!globalForEmbeddings.__atelierMiniLmExtractorPromise) {
    globalForEmbeddings.__atelierMiniLmExtractorPromise = (async () => {
      const { pipeline, env } = await import("@huggingface/transformers");
      env.cacheDir = path.join(process.cwd(), ".cache", "huggingface");
      const extractor = await pipeline(
        "feature-extraction",
        LOCAL_EMBEDDING_MODEL,
        { dtype: "q8" }
      );
      return extractor as unknown as FeatureExtractionFn;
    })().catch((err) => {
      globalForEmbeddings.__atelierMiniLmExtractorPromise = undefined;
      throw err;
    });
  }
  return globalForEmbeddings.__atelierMiniLmExtractorPromise;
}

async function generateLocalEmbedding(text: string): Promise<number[]> {
  const extractor = await getLocalExtractor();
  const output = await extractor(text, { pooling: "mean", normalize: true });
  return normalizeVector(Array.from(output.data));
}

async function generateOpenAIEmbedding(
  text: string,
  model: string,
  dim: number
): Promise<number[]> {
  const apiKey = process.env.OPENAI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error("OPENAI_API_KEY is not configured.");
  }

  const res = await fetchWithTimeout(
    "https://api.openai.com/v1/embeddings",
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model,
        input: text,
        dimensions: dim,
      }),
    },
    20_000,
    "OpenAI Embeddings"
  );
  const data = (await res.json()) as {
    data?: Array<{ embedding?: number[] }>;
    error?: { message?: string };
  };
  if (!res.ok || !data.data?.[0]?.embedding) {
    throw new Error(
      data.error?.message || `OpenAI embeddings request failed (${res.status})`
    );
  }
  return normalizeVector(data.data[0].embedding);
}

async function generateGeminiEmbedding(
  text: string,
  model: string,
  dim: number
): Promise<number[]> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is not configured.");
  }

  const res = await fetchWithTimeout(
    `https://generativelanguage.googleapis.com/v1beta/models/${model}:embedContent`,
    {
      method: "POST",
      headers: {
        "x-goog-api-key": apiKey,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: `models/${model}`,
        content: { parts: [{ text }] },
        outputDimensionality: dim,
      }),
    },
    20_000,
    "Google Gemini Embeddings"
  );
  const data = (await res.json()) as {
    embedding?: { values?: number[] };
    error?: { message?: string };
  };
  if (!res.ok || !data.embedding?.values) {
    throw new Error(
      data.error?.message || `Gemini embeddings request failed (${res.status})`
    );
  }
  return normalizeVector(data.embedding.values);
}

export async function generateTextEmbedding(
  text: string
): Promise<GeneratedEmbedding> {
  const cleanText = text.trim() || "studio fashion asset";
  const cfg = getActiveEmbeddingConfig();

  let vector: number[];
  if (cfg.provider === "openai") {
    vector = await generateOpenAIEmbedding(cleanText, cfg.model, cfg.dim);
  } else if (cfg.provider === "gemini") {
    vector = await generateGeminiEmbedding(cleanText, cfg.model, cfg.dim);
  } else {
    vector = await generateLocalEmbedding(cleanText);
  }

  return {
    vector,
    provider: cfg.provider,
    model: cfg.model,
    dim: vector.length,
  };
}
