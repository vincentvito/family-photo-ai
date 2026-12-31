import type { AspectRatio } from "@/lib/providers/types";

/**
 * Single source of truth for every Replicate model slug we run. Update the
 * value here and the change propagates to generation, refinement, and upscale.
 */
export const MODELS = {
  qwenImage35: "alibaba/qwen-image-3.5",
  /** Black Forest Labs FLUX 3 Image, configured for 2K resolution. */
  flux3Image: "black-forest-labs/flux-3-image",
  /** Google Nano Banana 2 - used for both initial generation and refinement. */
  nanoBanana: "google/nano-banana-2",
  /** Google Nano Banana 3, configured for 2K resolution. */
  nanoBanana3: "google/nano-banana-3",
  /** Google Nano Banana Pro - higher-resolution image generation/editing model. */
  nanoBananaPro: "google/nano-banana-pro",
  /** OpenAI GPT Image 2 - default photoreal model. */
  gptImage2: "openai/gpt-image-2",
  /** OpenAI GPT Image 2.5 Flare - high-quality family shoots. */
  gptImage25Flare: "openai/gpt-image-2.5-flare",
  /** OpenAI GPT Image 2.5 Sunburst - high-quality family shoots. */
  gptImage25Sunburst: "openai/gpt-image-2.5-sunburst",
  /** Print-ready upscaler (preferred). */
  clarityUpscaler: "philz1337x/clarity-upscaler",
  /** Fallback upscaler when Clarity is unavailable. */
  realEsrgan: "nightmareai/real-esrgan",
} as const;

export type ModelSlug = (typeof MODELS)[keyof typeof MODELS];

/**
 * Generation-capable models. The `id` is what we persist on
 * `generations.model` and accept from admin UIs; the `slug` is the Replicate
 * model identifier. Pricing is per output image at the configured tier so the
 * admin can see cost before kicking off a shoot.
 */
export type GenerationModelId =
  | "qwen-image-3.5"
  | "flux-3-image"
  | "nanobanana"
  | "nano-banana-3"
  | "nano-banana-pro"
  | "gpt-image-2"
  | "gpt-image-2-high"
  | "openai-sunburst-medium"
  | "openai-flare-medium"
  | "gpt-image-2.5-flare"
  | "gpt-image-2.5-sunburst";

export type GptImageQuality = "low" | "medium" | "high" | "auto";

export type GenerationModel = {
  id: GenerationModelId;
  slug: ModelSlug;
  label: string;
  /** Roughly USD per output image; null when no fixed estimate is available. */
  priceUsd: number | null;
  priceLabel: string;
  /** Configuration tier shown in the UI, such as "1K resolution" or "Medium quality". */
  tierLabel: string;
  supportedAspectRatios: readonly AspectRatio[];
  gptImageQuality?: GptImageQuality;
  provider?: "openai";
  openaiModel?: "gpt-image-2.5-sunburst" | "gpt-image-2.5-flare";
};

const SUPPORTED_ASPECTS: readonly AspectRatio[] = ["1:1", "3:2", "2:3"];

// Official Sunburst and Flare model pages, checked 2026-09-28.
// Both use these rates. GPT Image 2 per-image estimates do not apply to 2.5.
const OPENAI_OUTPUT_PRICE_LABEL = "US$30 / 1M output tokens";

export const MODEL_CATALOG: Record<GenerationModelId, GenerationModel> = {
  "nano-banana-3": {
    id: "nano-banana-3",
    slug: MODELS.nanoBanana3,
    label: "Nano Banana 3 · 2K",
    priceUsd: 0.0336,
    priceLabel: "$0.0336 / image",
    tierLabel: "2K resolution",
    supportedAspectRatios: SUPPORTED_ASPECTS,
  },
  "qwen-image-3.5": {
    id: "qwen-image-3.5",
    slug: MODELS.qwenImage35,
    label: "Qwen Image 3.5 · 2K",
    priceUsd: null,
    priceLabel: "$0.024 / image + $0.008 / input MP",
    tierLabel: "2K resolution",
    supportedAspectRatios: SUPPORTED_ASPECTS,
  },
  "flux-3-image": {
    id: "flux-3-image",
    slug: MODELS.flux3Image,
    label: "FLUX 3 Image · 2K",
    priceUsd: 0.048,
    priceLabel: "$0.048 / image",
    tierLabel: "2K resolution",
    supportedAspectRatios: SUPPORTED_ASPECTS,
  },
  "openai-sunburst-medium": {
    id: "openai-sunburst-medium",
    slug: MODELS.gptImage25Sunburst,
    provider: "openai",
    openaiModel: "gpt-image-2.5-sunburst",
    label: "Sunburst · OpenAI direct",
    priceUsd: null,
    priceLabel: OPENAI_OUTPUT_PRICE_LABEL,
    tierLabel: "High quality",
    supportedAspectRatios: SUPPORTED_ASPECTS,
    gptImageQuality: "high",
  },
  "openai-flare-medium": {
    id: "openai-flare-medium",
    slug: MODELS.gptImage25Flare,
    provider: "openai",
    openaiModel: "gpt-image-2.5-flare",
    label: "Flare · OpenAI direct",
    priceUsd: null,
    priceLabel: OPENAI_OUTPUT_PRICE_LABEL,
    tierLabel: "High quality",
    supportedAspectRatios: SUPPORTED_ASPECTS,
    gptImageQuality: "high",
  },
  "gpt-image-2.5-sunburst": {
    id: "gpt-image-2.5-sunburst",
    slug: MODELS.gptImage25Sunburst,
    label: "GPT Image 2.5 Sunburst · Pro quality",
    priceUsd: 0.128,
    priceLabel: "Approx. $0.128 / image",
    tierLabel: "High quality",
    supportedAspectRatios: SUPPORTED_ASPECTS,
    gptImageQuality: "high",
  },
  "gpt-image-2.5-flare": {
    id: "gpt-image-2.5-flare",
    slug: MODELS.gptImage25Flare,
    label: "GPT Image 2.5 Flare · FAST",
    priceUsd: 0.13,
    priceLabel: "Approx. $0.13 / image",
    tierLabel: "High quality",
    supportedAspectRatios: SUPPORTED_ASPECTS,
    gptImageQuality: "high",
  },
  nanobanana: {
    id: "nanobanana",
    slug: MODELS.nanoBanana,
    label: "Nano Banana 2",
    priceUsd: 0.067,
    priceLabel: "$0.067 / image",
    tierLabel: "2K resolution",
    supportedAspectRatios: SUPPORTED_ASPECTS,
  },
  "nano-banana-pro": {
    id: "nano-banana-pro",
    slug: MODELS.nanoBananaPro,
    label: "Nano Banana Pro",
    priceUsd: 0.15,
    priceLabel: "$0.15 / image",
    tierLabel: "2K resolution",
    supportedAspectRatios: SUPPORTED_ASPECTS,
  },
  "gpt-image-2": {
    id: "gpt-image-2",
    slug: MODELS.gptImage2,
    label: "GPT Image 2",
    priceUsd: 0.047,
    priceLabel: "$0.047 / image",
    tierLabel: "High quality",
    supportedAspectRatios: SUPPORTED_ASPECTS,
    gptImageQuality: "high",
  },
  "gpt-image-2-high": {
    id: "gpt-image-2-high",
    slug: MODELS.gptImage2,
    label: "GPT Image 2 High",
    priceUsd: 0.128,
    priceLabel: "$0.128 / image",
    tierLabel: "High quality",
    supportedAspectRatios: SUPPORTED_ASPECTS,
    gptImageQuality: "high",
  },
};

export const GENERATION_MODEL_IDS = Object.keys(MODEL_CATALOG) as GenerationModelId[];

export function isOpenAIModel(id: string): boolean {
  return getModel(id)?.provider === "openai";
}

export function getModel(id: string): GenerationModel | null {
  return id in MODEL_CATALOG ? MODEL_CATALOG[id as GenerationModelId] : null;
}

export function isAspectSupported(modelId: GenerationModelId, aspect: AspectRatio): boolean {
  return MODEL_CATALOG[modelId].supportedAspectRatios.includes(aspect);
}
