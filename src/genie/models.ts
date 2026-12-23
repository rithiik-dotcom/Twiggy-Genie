import { google } from "@ai-sdk/google";
import { createOpenAICompatible } from "@ai-sdk/openai-compatible";
import type { LanguageModelV4 } from "@ai-sdk/provider";

const fromEnv = (name: string) => process.env[name]?.trim() || undefined;

export const DEFAULT_MODEL = "gemini-3.5-flash-lite";
export const modelId = () => fromEnv("GENIE_MODEL") ?? DEFAULT_MODEL;

/** Google counts the daily limit for each model, so these work with the same key. */
const otherGemini = (id: string) => () =>
  fromEnv("GOOGLE_GENERATIVE_AI_API_KEY") && id !== modelId() ? google(id) : null;

/** Each one returns null when its key is missing, and is then skipped. */
export const PROVIDERS = {
  gemini: () => (fromEnv("GOOGLE_GENERATIVE_AI_API_KEY") ? google(modelId()) : null),
  "gemini-3.1": otherGemini("gemini-3.1-flash-lite"),
  "gemini-3": otherGemini("gemini-3-flash-preview"),
  openrouter: () => {
    const apiKey = fromEnv("OPENROUTER_API_KEY");
    if (!apiKey) return null;
    return createOpenAICompatible({
      name: "openrouter",
      baseURL: "https://openrouter.ai/api/v1",
      apiKey,
    })(fromEnv("OPENROUTER_MODEL") ?? "nvidia/nemotron-3.5-super-vl:free");
  },
  /** Ollama's hosted service. A laptop cannot be reached from a server. */
  ollama: () => {
    const apiKey = fromEnv("OLLAMA_API_KEY");
    if (!apiKey) return null;
    return createOpenAICompatible({
      name: "ollama",
      baseURL: "https://ollama.com/v1",
      apiKey,
    })(fromEnv("OLLAMA_MODEL") ?? "gemma4:31b");
  },
} satisfies Record<string, () => LanguageModelV4 | null>;

export type Provider = keyof typeof PROVIDERS;

/** Every model we have a key for, in the order to try them. */
export const availableModels = (): LanguageModelV4[] =>
  Object.values(PROVIDERS).flatMap((create) => create() ?? []);
