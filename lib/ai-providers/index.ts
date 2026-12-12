import { geminiProvider } from "./gemini";
import { localSdProvider } from "./local-sd";
import { openaiProvider } from "./openai";
import { replicateProvider } from "./replicate";
import {
  AI_PROVIDER_CATALOG,
  type AIProviderAdapter,
  type AIProviderId,
} from "./types";

const PROVIDER_REGISTRY: Record<AIProviderId, AIProviderAdapter> = {
  gemini: geminiProvider,
  replicate: replicateProvider,
  openai: openaiProvider,
  "local-sd": localSdProvider,
};

export function getAIProvider(providerId: string): AIProviderAdapter {
  const adapter = PROVIDER_REGISTRY[providerId as AIProviderId];
  if (!adapter) {
    throw new Error(
      `Unsupported AI provider "${providerId}". Available providers: ${Object.keys(
        PROVIDER_REGISTRY
      ).join(", ")}.`
    );
  }
  return adapter;
}

export { AI_PROVIDER_CATALOG };
export type {
  AIProviderAdapter,
  AIProviderId,
  AIProviderInfo,
  GenerateImageOutput,
  GenerateImageRequest,
  GenerationSettings,
} from "./types";
