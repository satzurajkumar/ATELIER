import { readPublicImageAsBase64 } from "@/lib/storage";
import { fetchWithTimeout } from "./fetch-timeout";
import type {
  AIProviderAdapter,
  GenerateImageOutput,
  GenerateImageRequest,
} from "./types";

interface OpenAIImageResponse {
  data?: Array<{
    b64_json?: string;
    url?: string;
  }>;
  error?: {
    message?: string;
  };
}

export const openaiProvider: AIProviderAdapter = {
  id: "openai",
  label: "OpenAI Images",
  defaultModel: "gpt-image-1",

  async generate(request: GenerateImageRequest): Promise<GenerateImageOutput> {
    const apiKey = process.env.OPENAI_API_KEY;
    if (!apiKey) {
      throw new Error(
        "OPENAI_API_KEY is not set in .env.local. Add your OpenAI API key to use the OpenAI provider."
      );
    }

    const model =
      request.model?.trim() ||
      process.env.OPENAI_MODEL?.trim() ||
      this.defaultModel;

    const refPaths = request.referenceFiles ?? [];
    const canUseEdits = refPaths.length > 0 && model === "gpt-image-1";

    let response: Response;

    if (canUseEdits) {
      const formData = new FormData();
      formData.append("model", model);
      formData.append("prompt", request.prompt);
      formData.append("size", "1024x1536");

      for (const [idx, refPath] of refPaths.slice(0, 8).entries()) {
        try {
          const { base64, mimeType } = await readPublicImageAsBase64(refPath);
          const bytes = Buffer.from(base64, "base64");
          const ext = mimeType === "image/webp" ? "webp" : "png";
          const blob = new Blob([bytes], { type: mimeType });
          formData.append("image[]", blob, `reference-${idx}.${ext}`);
        } catch (err) {
          console.warn(`Skipping unreadable reference image ${refPath}:`, err);
        }
      }

      response = await fetchWithTimeout(
        "https://api.openai.com/v1/images/edits",
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${apiKey}`,
          },
          body: formData,
        },
        90_000,
        "OpenAI Images"
      );
    } else {
      const body: Record<string, unknown> = {
        model,
        prompt: request.prompt,
        n: 1,
      };
      if (model === "dall-e-3") {
        body.response_format = "b64_json";
        body.size = "1024x1792";
      } else {
        body.size = "1024x1536";
      }

      response = await fetchWithTimeout(
        "https://api.openai.com/v1/images/generations",
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${apiKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify(body),
        },
        90_000,
        "OpenAI Images"
      );
    }

    const payload = (await response.json()) as OpenAIImageResponse;

    if (!response.ok) {
      throw new Error(
        payload.error?.message || `OpenAI API returned HTTP ${response.status}`
      );
    }

    const item = payload.data?.[0];
    if (item?.b64_json) {
      return {
        imageBuffer: Buffer.from(item.b64_json, "base64"),
        modelUsed: model,
      };
    }

    if (item?.url) {
      const imgRes = await fetchWithTimeout(item.url, {}, 45_000, "OpenAI Image Download");
      if (!imgRes.ok) {
        throw new Error(`Failed to download OpenAI image: HTTP ${imgRes.status}`);
      }
      const arr = await imgRes.arrayBuffer();
      return {
        imageBuffer: Buffer.from(arr),
        modelUsed: model,
      };
    }

    throw new Error("OpenAI response did not contain image data.");
  },
};
