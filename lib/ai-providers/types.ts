export type AIProviderId = "gemini" | "openai" | "local-sd" | "replicate";

export interface GenerationSettings {
  aspectRatio?: string;
  resolution?: "1K" | "2K" | "4K";
  width?: number;
  height?: number;
  steps?: number;
  negativePrompt?: string;
  seed?: number;
}

export interface GenerateImageRequest {
  prompt: string;
  model?: string;
  referenceFiles?: string[];
  settings?: GenerationSettings;
}

export interface GenerateImageOutput {
  imageBuffer: Buffer;
  modelUsed: string;
  providerMetadata?: Record<string, unknown>;
}

export interface AIProviderAdapter {
  readonly id: AIProviderId;
  readonly label: string;
  readonly defaultModel: string;
  generate(request: GenerateImageRequest): Promise<GenerateImageOutput>;
}

export interface AIProviderInfo {
  id: AIProviderId;
  label: string;
  defaultModel: string;
  models: string[];
  description: string;
}

export const AI_PROVIDER_CATALOG: AIProviderInfo[] = [
  {
    id: "gemini",
    label: "Google Gemini",
    defaultModel: "gemini-3.1-flash-image",
    models: [
      "gemini-3.1-flash-image",
      "gemini-nano-banana-2.1",
      "gemini-3-pro-image",
    ],
    description: "Multimodal image generation using local reference assets as base64 inputs.",
  },
  {
    id: "replicate",
    label: "Replicate",
    defaultModel: "google/nano-banana-2.1",
    models: ["google/nano-banana-2.1"],
    description: "Run Google Nano Banana 2.1 on Replicate with up to 14 reference images.",
  },
  {
    id: "openai",
    label: "OpenAI Images",
    defaultModel: "gpt-image-1",
    models: ["gpt-image-1", "dall-e-3"],
    description: "OpenAI image generation and reference-guided edits.",
  },
  {
    id: "local-sd",
    label: "Local SD (Forge / A1111)",
    defaultModel: "sdxl-local",
    models: ["sdxl-local", "flux-local"],
    description: "Local Automatic1111 or Stable Diffusion WebUI Forge /sdapi/v1/txt2img.",
  },
];
