import { readPublicImageAsBase64 } from "@/lib/storage";
import { fetchWithTimeout } from "./fetch-timeout";
import type {
  AIProviderAdapter,
  GenerateImageOutput,
  GenerateImageRequest,
} from "./types";

const MAX_INLINE_DATA_URL_BYTES = 200 * 1024;
const POLL_INTERVAL_MS = 1500;
const MAX_POLL_ATTEMPTS = 80; // ~120s

interface ReplicateFileResponse {
  id?: string;
  urls?: {
    get?: string;
  };
  detail?: string;
}

interface ReplicatePredictionResponse {
  id?: string;
  status?: "starting" | "processing" | "succeeded" | "failed" | "canceled";
  output?: string | string[] | null;
  error?: string | null;
  detail?: string;
  metrics?: {
    predict_time?: number;
  };
  urls?: {
    get?: string;
  };
}

async function prepareReplicateImageInput(
  refPath: string,
  apiToken: string,
  index: number
): Promise<string | null> {
  try {
    const { base64, mimeType } = await readPublicImageAsBase64(refPath);
    const bytes = Buffer.from(base64, "base64");

    if (bytes.byteLength <= MAX_INLINE_DATA_URL_BYTES) {
      return `data:${mimeType};base64,${base64}`;
    }

    const ext = mimeType === "image/webp" ? "webp" : "png";
    const formData = new FormData();
    formData.append(
      "content",
      new Blob([bytes], { type: mimeType }),
      `reference-${index}.${ext}`
    );

    const uploadRes = await fetchWithTimeout(
      "https://api.replicate.com/v1/files",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiToken}`,
        },
        body: formData,
      },
      30_000,
      "Replicate Files"
    );

    const uploadJson = (await uploadRes.json()) as ReplicateFileResponse;
    if (!uploadRes.ok || !uploadJson.urls?.get) {
      throw new Error(
        uploadJson.detail ||
          `Failed to upload reference image to Replicate Files API (HTTP ${uploadRes.status})`
      );
    }

    return uploadJson.urls.get;
  } catch (err) {
    console.warn(`Skipping reference image ${refPath} for Replicate:`, err);
    return null;
  }
}

export const replicateProvider: AIProviderAdapter = {
  id: "replicate",
  label: "Replicate (Nano Banana 2.1)",
  defaultModel: "google/nano-banana-2.1",

  async generate(request: GenerateImageRequest): Promise<GenerateImageOutput> {
    const apiToken = process.env.REPLICATE_API_TOKEN?.trim();
    if (!apiToken) {
      throw new Error(
        "REPLICATE_API_TOKEN is not set in .env.local. Add your Replicate API token to use the Replicate provider."
      );
    }

    const model =
      request.model?.trim() ||
      process.env.REPLICATE_MODEL?.trim() ||
      this.defaultModel;

    const parts = model.split("/").filter(Boolean);
    if (parts.length !== 2) {
      throw new Error(
        `Invalid Replicate model "${model}". Expected format "owner/model" (e.g. "google/nano-banana-2.1").`
      );
    }
    const [owner, modelName] = parts;

    const refPaths = (request.referenceFiles ?? []).slice(0, 14);
    const preparedRefs = await Promise.all(
      refPaths.map((refPath, idx) =>
        prepareReplicateImageInput(refPath, apiToken, idx)
      )
    );
    const imageInputs = preparedRefs.filter((url): url is string =>
      Boolean(url)
    );

    const input: Record<string, unknown> = {
      prompt: request.prompt,
      output_format: "png",
    };

    if (imageInputs.length > 0) {
      input.image_input = imageInputs;
    }

    if (request.settings?.aspectRatio) {
      input.aspect_ratio = request.settings.aspectRatio;
    }

    if (request.settings?.resolution) {
      input.resolution = request.settings.resolution;
    }

    const createRes = await fetchWithTimeout(
      `https://api.replicate.com/v1/models/${owner}/${modelName}/predictions`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiToken}`,
          "Content-Type": "application/json",
          Prefer: "wait=60",
        },
        body: JSON.stringify({ input }),
      },
      75_000,
      "Replicate Predictions"
    );

    let prediction = (await createRes.json()) as ReplicatePredictionResponse;

    if (!createRes.ok) {
      throw new Error(
        prediction.detail ||
          prediction.error ||
          `Replicate API returned HTTP ${createRes.status}`
      );
    }

    let attempts = 0;
    while (
      (prediction.status === "starting" ||
        prediction.status === "processing") &&
      attempts < MAX_POLL_ATTEMPTS
    ) {
      attempts += 1;
      await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));

      const pollUrl =
        prediction.urls?.get ||
        `https://api.replicate.com/v1/predictions/${prediction.id}`;
      const pollRes = await fetchWithTimeout(
        pollUrl,
        {
          headers: {
            Authorization: `Bearer ${apiToken}`,
          },
        },
        15_000,
        "Replicate Polling"
      );
      prediction = (await pollRes.json()) as ReplicatePredictionResponse;

      if (!pollRes.ok) {
        throw new Error(
          prediction.detail ||
            prediction.error ||
            `Failed polling Replicate prediction (HTTP ${pollRes.status})`
        );
      }
    }

    if (prediction.status !== "succeeded") {
      throw new Error(
        prediction.error ||
          `Replicate prediction ended with status "${prediction.status ?? "unknown"}".`
      );
    }

    const outputUrl =
      typeof prediction.output === "string"
        ? prediction.output
        : Array.isArray(prediction.output)
          ? prediction.output[0]
          : null;

    if (!outputUrl) {
      throw new Error(
        "Replicate prediction succeeded but returned no output image URL."
      );
    }

    const downloadHeaders: Record<string, string> = {};
    if (outputUrl.startsWith("https://api.replicate.com/")) {
      downloadHeaders.Authorization = `Bearer ${apiToken}`;
    }

    const imgRes = await fetchWithTimeout(
      outputUrl,
      { headers: downloadHeaders },
      45_000,
      "Replicate Output Download"
    );
    if (!imgRes.ok) {
      throw new Error(
        `Failed to download Replicate output image: HTTP ${imgRes.status}`
      );
    }

    const arr = await imgRes.arrayBuffer();

    return {
      imageBuffer: Buffer.from(arr),
      modelUsed: model,
      providerMetadata: {
        predictionId: prediction.id,
        predictTime: prediction.metrics?.predict_time,
        referenceCount: imageInputs.length,
        resolution: request.settings?.resolution ?? "1K",
      },
    };
  },
};
