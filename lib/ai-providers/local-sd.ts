import { fetchWithTimeout } from "./fetch-timeout";
import type {
  AIProviderAdapter,
  GenerateImageOutput,
  GenerateImageRequest,
} from "./types";

interface LocalSDResponse {
  images?: string[];
  info?: string;
  detail?: string;
}

export const localSdProvider: AIProviderAdapter = {
  id: "local-sd",
  label: "Local SD (Forge / A1111)",
  defaultModel: "sdxl-local",

  async generate(request: GenerateImageRequest): Promise<GenerateImageOutput> {
    const baseUrl = (
      process.env.LOCAL_SD_URL?.trim() || "http://127.0.0.1:7860"
    ).replace(/\/+$/, "");

    const endpoint = `${baseUrl}/sdapi/v1/txt2img`;
    const width = request.settings?.width ?? 768;
    const height = request.settings?.height ?? 1024;
    const steps = request.settings?.steps ?? 28;
    const negativePrompt =
      request.settings?.negativePrompt ??
      "blurry, distorted anatomy, watermark, low quality, text";

    let response: Response;
    try {
      response = await fetchWithTimeout(
        endpoint,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            prompt: request.prompt,
            negative_prompt: negativePrompt,
            steps,
            width,
            height,
            seed: request.settings?.seed ?? -1,
            cfg_scale: 7,
          }),
        },
        120_000,
        "Local Stable Diffusion"
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      throw new Error(
        `Could not reach local Stable Diffusion server at ${baseUrl}. Ensure Forge/Automatic1111 is running with --api. (${msg})`
      );
    }

    const payload = (await response.json()) as LocalSDResponse;

    if (!response.ok) {
      throw new Error(
        payload.detail || `Local SD endpoint returned HTTP ${response.status}`
      );
    }

    const rawBase64 = payload.images?.[0];
    if (!rawBase64) {
      throw new Error("Local SD response did not return any generated images.");
    }

    const cleanedBase64 = rawBase64.replace(/^data:image\/\w+;base64,/, "");

    return {
      imageBuffer: Buffer.from(cleanedBase64, "base64"),
      modelUsed: request.model?.trim() || this.defaultModel,
      providerMetadata: {
        endpoint,
        width,
        height,
        steps,
      },
    };
  },
};
