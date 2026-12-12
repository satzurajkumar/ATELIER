import { readPublicImageAsBase64 } from "@/lib/storage";
import { fetchWithTimeout } from "./fetch-timeout";
import type {
  AIProviderAdapter,
  GenerateImageOutput,
  GenerateImageRequest,
} from "./types";

interface GeminiInteractionBlock {
  type?: string;
  data?: string;
  text?: string;
  mime_type?: string;
}

interface GeminiInteractionStep {
  type?: string;
  content?: GeminiInteractionBlock[];
}

interface GeminiInteractionResponse {
  id?: string;
  status?: string;
  output_image?: {
    data?: string;
    mime_type?: string;
  };
  steps?: GeminiInteractionStep[];
  errors?: Array<{ code?: string; message?: string }>;
  error?: { message?: string };
}

export const geminiProvider: AIProviderAdapter = {
  id: "gemini",
  label: "Google Gemini",
  defaultModel: "gemini-3.1-flash-image",

  async generate(request: GenerateImageRequest): Promise<GenerateImageOutput> {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      throw new Error(
        "GEMINI_API_KEY is not set in .env.local. Add your Google Gemini API key to use the Gemini provider."
      );
    }

    const model =
      request.model?.trim() ||
      process.env.GEMINI_MODEL?.trim() ||
      this.defaultModel;

    const inputItems: Array<Record<string, unknown>> = [
      { type: "text", text: request.prompt },
    ];

    // Load up to 14 local reference assets as base64 for multimodal composition
    const refPaths = (request.referenceFiles ?? []).slice(0, 14);
    for (const refPath of refPaths) {
      try {
        const { base64, mimeType } = await readPublicImageAsBase64(refPath);
        inputItems.push({
          type: "image",
          mime_type: mimeType,
          data: base64,
        });
      } catch (err) {
        console.warn(`Skipping unreadable reference image ${refPath}:`, err);
      }
    }

    const responseFormat: Record<string, unknown> = {
      type: "image",
    };
    if (request.settings?.aspectRatio) {
      responseFormat.aspect_ratio = request.settings.aspectRatio;
    }

    const response = await fetchWithTimeout(
      "https://generativelanguage.googleapis.com/v1beta/interactions",
      {
        method: "POST",
        headers: {
          "x-goog-api-key": apiKey,
          "Content-Type": "application/json",
          "Api-Revision": "2026-05-20",
        },
        body: JSON.stringify({
          model,
          input: inputItems,
          response_format: responseFormat,
        }),
      },
      90_000,
      "Google Gemini"
    );

    const payload = (await response.json()) as GeminiInteractionResponse;

    if (!response.ok) {
      const message =
        payload.error?.message ||
        payload.errors?.[0]?.message ||
        `Gemini API returned HTTP ${response.status}`;
      throw new Error(message);
    }

    if (payload.errors && payload.errors.length > 0) {
      throw new Error(
        payload.errors[0].message || "Gemini interaction returned an error."
      );
    }

    let base64Image = payload.output_image?.data;

    if (!base64Image && Array.isArray(payload.steps)) {
      for (const step of payload.steps) {
        if (step.type === "model_output" && Array.isArray(step.content)) {
          for (const block of step.content) {
            if (block.type === "image" && block.data) {
              base64Image = block.data;
            }
          }
        }
      }
    }

    if (!base64Image) {
      throw new Error(
        "Gemini response did not contain a generated image payload."
      );
    }

    return {
      imageBuffer: Buffer.from(base64Image, "base64"),
      modelUsed: model,
      providerMetadata: {
        interactionId: payload.id,
        referenceCount: inputItems.length - 1,
      },
    };
  },
};
