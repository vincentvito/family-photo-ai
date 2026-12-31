import { fetchOutputImage, getReplicateClient } from "./client";
import { MODEL_CATALOG, type GenerationModelId, isAspectSupported } from "./models";
import { stripSpecCameraFraming } from "@/lib/prompts";
import { publicUrl } from "@/lib/storage";
import type { AspectRatio, Subject } from "@/lib/providers/types";
import { CUSTOM_SCENE_COMPOSITION_DIRECTIVE } from "@/lib/themes";
import type { ReferenceOutputInput } from "@/lib/vibe-reference";
import { referenceInputUrls } from "@/lib/vibe-reference";

export type StartPredictionsArgs = {
  prompt: string;
  slotPrompts?: readonly string[];
  aspectRatio: AspectRatio;
  subjects: Subject[];
  locationReferencePath?: string | null;
  variants?: number;
  variationPrompts?: readonly string[];
  modelId: GenerationModelId;
  /** Admin-edited complete prompts bypass the variant composition rules. */
  exactPrompts?: boolean;
};

/**
 * Per-slot record stored in `generations.replicate_prediction_ids` (JSON
 * array). Each slot maps 1:1 to a UI variant tile and is independently
 * retryable when the model errors transiently.
 */
export type PredictionSlot = {
  id: string;
  retries: number;
  slotIndex?: number;
  basePrompt?: string;
  exactPrompt?: boolean;
  variationPrompt?: string;
  themeId?: string;
  artStyleId?: string;
  referenceInputIndex?: number;
};

export function resolvePredictionRetryContext(
  slot: PredictionSlot,
  generation: { prompt: string; themeId: string },
) {
  return {
    basePrompt: slot.basePrompt ?? generation.prompt,
    themeId: slot.themeId ?? generation.themeId,
  };
}

type CompositionMode = {
  cropType: string;
  cameraDistance: string;
  facePriority: "critical" | "high" | "medium";
  environmentPriority: "low" | "medium" | "high";
  poseStyle: string;
  lensStyle: string;
  spacingRule: string;
  subjectSize: string;
  backgroundComplexity: "simple" | "moderate" | "rich";
};

type ScenePressure = "low" | "medium" | "high" | "very-high";

// Bare "space" also describes composition (negative, greeting, or wall space).
// Require an explicit setting before applying outer-space scene direction.
const SPACE_SCENE_PATTERN =
  /\b(?:(?:outer|deep|in)[\s-]+space|space[\s-]+(?:station|opera|adventure))\b/iu;

/**
 * Fan out one Replicate prediction per variant against the chosen model and
 * return the slot records (id + retries=0). Predictions run async on
 * Replicate; reconcile each slot later with `reconcilePrediction()`.
 */
export async function createGenerationPredictions(
  args: StartPredictionsArgs,
  onSlotCreated?: (slot: PredictionSlot, slotIndex: number) => Promise<void>,
): Promise<{ slots: PredictionSlot[] }> {
  if (!isAspectSupported(args.modelId, args.aspectRatio)) {
    throw new Error(
      `${MODEL_CATALOG[args.modelId].label} does not support ${args.aspectRatio}. Supported: ${MODEL_CATALOG[args.modelId].supportedAspectRatios.join(", ")}.`,
    );
  }
  const variants = args.variants ?? 4;
  const imageUrls = buildReferenceUrls(args.subjects, args.locationReferencePath);

  const slotInputs = Array.from({ length: variants }, (_, i) => ({
    basePrompt:
      args.slotPrompts && args.slotPrompts.length > 0
        ? args.slotPrompts[i % args.slotPrompts.length]
        : args.prompt,
    variationPrompt:
      args.variationPrompts && args.variationPrompts.length > 0
        ? args.variationPrompts[i % args.variationPrompts.length]
        : undefined,
  }));

  const results = await Promise.allSettled(
    slotInputs.map(async (slot, i) => {
      const id = await createSinglePrediction({
        modelId: args.modelId,
        basePrompt: slot.basePrompt,
        variantIndex: i,
        aspectRatio: args.aspectRatio,
        variationPrompt: slot.variationPrompt,
        imageUrls,
        subjects: args.subjects,
        exactPrompt: args.exactPrompts,
      });
      const createdSlot: PredictionSlot = {
        id,
        retries: 0,
        ...(args.exactPrompts || slot.basePrompt !== args.prompt
          ? { basePrompt: slot.basePrompt }
          : {}),
        ...(!args.exactPrompts && slot.variationPrompt
          ? { variationPrompt: slot.variationPrompt }
          : {}),
        ...(args.exactPrompts ? { exactPrompt: true } : {}),
      };
      try {
        await onSlotCreated?.(createdSlot, i);
      } catch (error) {
        await Promise.allSettled([cancelPrediction(id)]);
        throw error;
      }
      return createdSlot;
    }),
  );

  const rejected = results.find(
    (result): result is PromiseRejectedResult => result.status === "rejected",
  );
  if (rejected) {
    const createdIds = results.flatMap((result) =>
      result.status === "fulfilled" ? [result.value.id] : [],
    );
    await Promise.allSettled(createdIds.map((id) => cancelPrediction(id)));
    throw rejected.reason;
  }

  return {
    slots: results.map((result) => (result as PromiseFulfilledResult<PredictionSlot>).value),
  };
}

export async function cancelPrediction(predictionId: string): Promise<void> {
  const client = await getReplicateClient();
  await client.predictions.cancel(predictionId);
}

export async function createReferencePredictions(
  inputs: readonly ReferenceOutputInput[],
  onSlotCreated?: (slot: PredictionSlot, slotIndex: number) => Promise<void>,
): Promise<{ slots: PredictionSlot[] }> {
  const results = await Promise.allSettled(
    inputs.map(async (input, index) => {
      const id = await createSavedReferencePrediction(input);
      const slot: PredictionSlot = {
        id,
        retries: 0,
        themeId: input.themeId,
        referenceInputIndex: index,
      };
      try {
        await onSlotCreated?.(slot, index);
      } catch (error) {
        await Promise.allSettled([cancelPrediction(id)]);
        throw error;
      }
      return slot;
    }),
  );
  const failure = results.find(
    (result): result is PromiseRejectedResult => result.status === "rejected",
  );
  if (failure) {
    await Promise.allSettled(
      results.flatMap((result) =>
        result.status === "fulfilled" ? [cancelPrediction(result.value.id)] : [],
      ),
    );
    throw failure.reason;
  }
  return {
    slots: results.map((result) => (result as PromiseFulfilledResult<PredictionSlot>).value),
  };
}

export function createSavedReferencePrediction(input: ReferenceOutputInput): Promise<string> {
  return createSinglePrediction({
    modelId: input.modelId,
    modelSlug: input.modelSlug,
    basePrompt: input.prompt,
    variantIndex: input.outputIndex,
    aspectRatio: input.aspectRatio,
    imageUrls: referenceInputUrls(input),
    exactPrompt: true,
    providerSettings: input.providerSettings,
  });
}

/**
 * Create a single Replicate prediction. Used both for the initial fan-out
 * and for retrying a single failed slot. Each call requests one output image;
 * we fan out N parallel calls per generation regardless of model so the slot
 * abstraction stays uniform.
 */
export async function createSinglePrediction(args: {
  modelId: GenerationModelId;
  modelSlug?: ReferenceOutputInput["modelSlug"];
  basePrompt: string;
  variantIndex: number;
  aspectRatio: AspectRatio;
  variationPrompt?: string;
  variationPrompts?: readonly string[];
  imageUrls: string[];
  subjects?: Subject[];
  /** Exact saved prompt for the reference method. */
  exactPrompt?: boolean;
  providerSettings?: ReferenceOutputInput["providerSettings"];
}): Promise<string> {
  const model = MODEL_CATALOG[args.modelId];
  if (model.provider === "openai")
    throw new Error("Direct OpenAI models must use the OpenAI job worker.");
  if (
    (args.modelId === "flux-3-image" || args.modelId === "qwen-image-3.5") &&
    args.imageUrls.length > 10
  ) {
    throw new Error(`${model.label} supports at most 10 reference images. Select fewer photos.`);
  }
  const client = await getReplicateClient();
  const prompt = args.exactPrompt
    ? args.basePrompt
    : buildVariantPrompt(
        args.basePrompt,
        args.variantIndex,
        args.aspectRatio,
        args.variationPrompt,
        args.variationPrompts,
        args.subjects,
      );

  const input =
    args.modelId === "qwen-image-3.5"
      ? {
          prompt,
          images: args.imageUrls,
          aspect_ratio: args.aspectRatio,
          resolution: args.providerSettings?.resolution ?? "2K",
          enable_prompt_expansion: false,
        }
      : args.modelId === "flux-3-image"
        ? {
            prompt,
            images: args.imageUrls,
            aspect_ratio: args.aspectRatio,
            resolution: args.providerSettings?.resolution ?? "2k",
            output_format: args.providerSettings?.outputFormat ?? "jpg",
            grounding: false,
          }
        : args.modelId === "nanobanana" || args.modelId === "nano-banana-3"
          ? {
              prompt,
              image_input: args.imageUrls,
              aspect_ratio: args.aspectRatio,
              resolution: args.providerSettings?.resolution ?? "2K",
              output_format: args.providerSettings?.outputFormat ?? "jpg",
            }
          : args.modelId === "nano-banana-pro"
            ? {
                prompt,
                image_input: args.imageUrls,
                aspect_ratio: args.aspectRatio,
                resolution: args.providerSettings?.resolution ?? "2K",
                output_format: args.providerSettings?.outputFormat ?? "jpg",
                safety_filter_level: args.providerSettings?.safetyFilterLevel ?? "block_only_high",
              }
            : {
                prompt,
                input_images: args.imageUrls,
                aspect_ratio: args.aspectRatio,
                quality: args.providerSettings?.quality ?? model.gptImageQuality ?? "high",
                number_of_images: 1,
                output_format: args.providerSettings?.outputFormat ?? "jpeg",
                moderation: args.providerSettings?.moderation ?? "low",
              };

  const prediction = await client.predictions.create({
    model: args.modelSlug ?? model.slug,
    input,
  });
  return prediction.id;
}

export function buildGenerationPredictionPrompts(args: {
  basePrompt: string;
  slotPrompts?: readonly string[];
  aspectRatio: AspectRatio;
  variants?: number;
  variationPrompts?: readonly string[];
  subjects?: Subject[];
}): string[] {
  const variants = args.variants ?? 4;
  return Array.from({ length: variants }, (_, variantIndex) => {
    const basePrompt =
      args.slotPrompts && args.slotPrompts.length > 0
        ? args.slotPrompts[variantIndex % args.slotPrompts.length]
        : args.basePrompt;
    return buildVariantPrompt(
      basePrompt,
      variantIndex,
      args.aspectRatio,
      args.variationPrompts && args.variationPrompts.length > 0
        ? args.variationPrompts[variantIndex % args.variationPrompts.length]
        : undefined,
      args.variationPrompts,
      args.subjects,
    );
  });
}

export function buildReferenceUrls(
  subjects: Subject[],
  locationReferencePath?: string | null,
): string[] {
  const urls: string[] = [];
  for (const subject of subjects) {
    for (const ref of subject.referencePaths) {
      urls.push(publicUrl(ref));
    }
  }
  if (locationReferencePath) {
    urls.push(publicUrl(locationReferencePath));
  }
  return urls;
}

export type ReconciledPrediction =
  | { status: "starting" | "processing" }
  | { status: "succeeded"; outputUrl: string }
  | { status: "failed" | "canceled"; error: string };

/**
 * Fetch a single prediction's current state from Replicate and normalize the
 * output shape to a single image URL on success.
 */
export async function reconcilePrediction(predictionId: string): Promise<ReconciledPrediction> {
  const client = await getReplicateClient();
  const prediction = await client.predictions.get(predictionId);

  switch (prediction.status) {
    case "starting":
    case "processing":
      return { status: prediction.status };
    case "succeeded": {
      const outputUrl = extractOutputUrl(prediction.output);
      if (!outputUrl) {
        return { status: "failed", error: "Prediction succeeded but returned no image URL" };
      }
      return { status: "succeeded", outputUrl };
    }
    case "failed":
    case "canceled":
      return {
        status: prediction.status,
        error: prediction.error ? String(prediction.error) : `Prediction ${prediction.status}`,
      };
    default:
      return { status: "failed", error: `Unknown prediction status: ${prediction.status}` };
  }
}

export const fetchPredictionImage = fetchOutputImage;

function extractOutputUrl(output: unknown): string | null {
  if (typeof output === "string") return output;
  if (Array.isArray(output) && output.length > 0) {
    return extractOutputUrl(output[0]);
  }
  return null;
}

function buildVariantPrompt(
  basePrompt: string,
  variant: number,
  aspectRatio: AspectRatio,
  variationPromptOverride?: string,
  variationPrompts?: readonly string[],
  subjects?: readonly Subject[],
): string {
  // Custom scenes already specify their creative direction. Recognize the
  // composer-owned line (also persisted for retries), not words in the scene.
  // Preset shot modes would otherwise impose new crops and photographic optics.
  if (
    basePrompt.split("\n").includes(`Composition anchor: ${CUSTOM_SCENE_COMPOSITION_DIRECTIVE}`)
  ) {
    return buildCustomVariantPrompt(basePrompt, variant);
  }

  const rawVariationPrompt = normalizeVariationPrompt(
    variationPromptOverride ??
      (variationPrompts && variationPrompts.length > 0
        ? variationPrompts[variant % variationPrompts.length]
        : "Use a natural alternate pose, gaze or micro-composition while keeping the same setting, light, wardrobe and mood."),
  );
  const subjectCount = subjects?.length ?? 0;
  const scenePressure = getScenePressure(`${basePrompt} ${rawVariationPrompt}`);
  const pressureTunedMode = tuneCompositionMode(
    getCompositionMode(variant, rawVariationPrompt),
    scenePressure,
  );
  const compositionMode =
    subjectCount >= 3
      ? tuneCompositionModeForSubjectCount(pressureTunedMode, subjectCount, aspectRatio)
      : pressureTunedMode;
  const shotDetail = stripCompositionLanguage(rawVariationPrompt);
  const expressionDirection = getExpressionDirection(`${basePrompt} ${rawVariationPrompt}`);
  const { identityLock, sceneBody } = splitIdentityLockBlock(basePrompt);
  const cleanedSceneBody = deduplicateSceneCameraLine(sceneBody);

  const blocks: string[] = [];
  if (identityLock) {
    blocks.push(identityLock);
  }
  blocks.push(
    [
      "Variant composition mode:",
      buildCompositionModePrompt(compositionMode, scenePressure, subjectCount, aspectRatio),
      "Variant composition mode owns crop, camera distance, subject scale, lens feel, spacing, and environment priority.",
    ].join("\n"),
  );
  blocks.push(`Shot detail: ${shotDetail}`);
  if (cleanedSceneBody) {
    blocks.push(cleanedSceneBody);
  }
  blocks.push(
    `Natural expressions: Allow relaxed, natural expressions that fit the scene while preserving each person's exact eye shape, brow structure, nose, jawline, and natural smile geometry. ${expressionDirection}`,
  );

  return blocks.join("\n\n").replace(/—|â€”/g, "-");
}

function splitIdentityLockBlock(basePrompt: string): {
  identityLock: string | null;
  sceneBody: string;
} {
  if (!basePrompt.startsWith("Identity lock:")) {
    return { identityLock: null, sceneBody: basePrompt };
  }
  const boundary = basePrompt.indexOf("\n\n");
  if (boundary === -1) {
    return { identityLock: basePrompt, sceneBody: "" };
  }
  return {
    identityLock: basePrompt.slice(0, boundary),
    sceneBody: basePrompt.slice(boundary + 2),
  };
}

function deduplicateSceneCameraLine(sceneBody: string): string {
  if (!sceneBody) return sceneBody;
  const blocks = sceneBody.split("\n\n");
  const updated: string[] = [];

  for (const block of blocks) {
    if (block.startsWith("Camera and framing:")) {
      const rawCamera = block.slice("Camera and framing:".length).trim();
      const opticalOnly = stripSpecCameraFraming(rawCamera);
      if (opticalOnly) {
        const punctuated = /[.!?]$/u.test(opticalOnly) ? opticalOnly : `${opticalOnly}.`;
        updated.push(`Camera and optics: ${punctuated}`);
      }
      continue;
    }
    updated.push(block);
  }

  return updated.join("\n\n");
}

function buildCustomVariantPrompt(basePrompt: string, variant: number): string {
  const variationIdeas = [
    "Create a clear first interpretation of the requested scene.",
    "Where left unspecified, explore a small change in gesture or expression.",
    "Where left unspecified, explore a small change in interaction or environmental detail.",
    "Where left unspecified, explore a small change in arrangement or scene detail.",
  ];

  return [
    basePrompt,
    "",
    `Custom scene variation ${variant + 1}:`,
    variationIdeas[variant % variationIdeas.length],
    "The user's requested medium, style, framing, viewpoint, crop, lighting and expressions take precedence over variation suggestions. Preserve every specified detail; vary only unspecified choices.",
    "Keep the exact selected subjects and their reference identities. Render recognizable features and coherent anatomy in the requested medium, including its intentional simplifications or abstraction.",
    "When expressions are unspecified, choose expressions that fit the requested scene while keeping each subject recognizable.",
  ]
    .join("\n")
    .replace(/—|â€”/g, "-");
}

function normalizeVariationPrompt(prompt: string): string {
  return prompt
    .replace(/\bselected cast\b/giu, "subjects")
    .replace(/\bfamily\b/giu, "subjects")
    .replace(/\beveryone\b/giu, "the subjects");
}

export function stripCompositionLanguage(prompt: string): string {
  return prompt
    .replace(/\b(?:full-body or three-quarter|full-body|head-to-toe)\b/giu, "")
    .replace(/\b(?:waist-up or shoulder-up|waist-up|shoulder-up)\b/giu, "close")
    .replace(/\b(?:knee-up|three-quarter)\b/giu, "medium")
    .replace(/\btight(?:er)?\b/giu, "intimate")
    .replace(/\bwide\b/giu, "environmental")
    .replace(/\bside-oriented cinematic walk\b/giu, "walking")
    .replace(/\bside-oriented street-crossing line\b/giu, "street-crossing line")
    .replace(/\bvertical album-cover framing\b/giu, "album-cover mood")
    .replace(/\s{2,}/gu, " ")
    .replace(/\s+,/gu, ",")
    .replace(/,\s*,/gu, ",")
    .replace(/:\s*,\s*/gu, ": ")
    .replace(/\band\s*\./gu, ".")
    .replace(/,\s*\./gu, ".")
    .trim();
}

function getScenePressure(text: string): ScenePressure {
  if (
    SPACE_SCENE_PATTERN.test(text) ||
    /\b(galactic|starship|hangar|royal|palace|court|guardian)\b/iu.test(text)
  ) {
    return "very-high";
  }
  if (/\b(crosswalk|zebra|runway|fashion|stage|concert|editorial|city-office)\b/iu.test(text)) {
    return "high";
  }
  if (/\b(city|bridge|cafe|café|kitchen|orchard|market|room|interior|table)\b/iu.test(text)) {
    return "medium";
  }
  return "low";
}

function tuneCompositionMode(mode: CompositionMode, pressure: ScenePressure): CompositionMode {
  if (pressure === "low") return mode;

  if (pressure === "medium") {
    return {
      ...mode,
      spacingRule: `${mode.spacingRule}; preserve equal visual importance for each subject`,
    };
  }

  if (pressure === "high") {
    return {
      ...mode,
      facePriority: mode.facePriority === "medium" ? "high" : mode.facePriority,
      backgroundComplexity:
        mode.backgroundComplexity === "rich" ? "moderate" : mode.backgroundComplexity,
      spacingRule: `${mode.spacingRule}; controlled subject separation and equal visual importance for each subject`,
    };
  }

  return {
    ...mode,
    facePriority: "critical",
    environmentPriority: mode.environmentPriority === "high" ? "medium" : mode.environmentPriority,
    backgroundComplexity: "moderate",
    spacingRule: `${mode.spacingRule}; strict subject separation and equal visual importance for each subject`,
  };
}

function tuneCompositionModeForSubjectCount(
  mode: CompositionMode,
  subjectCount: number,
  aspectRatio: AspectRatio,
): CompositionMode {
  if (subjectCount < 3) return mode;

  const isDistantEnvironmental =
    mode.cameraDistance === "moderate-wide" ||
    /35-50%|40-55%|35-55%/i.test(mode.subjectSize) ||
    mode.cropType.includes("environmental");

  const nextFacePriority: CompositionMode["facePriority"] =
    subjectCount >= 4 ? "critical" : mode.facePriority === "medium" ? "high" : mode.facePriority;

  const baseSpacingRule =
    subjectCount >= 4 && aspectRatio === "2:3"
      ? `${mode.spacingRule}; arrange in two staggered rows for 2:3 portrait balance`
      : mode.spacingRule;

  return {
    ...mode,
    facePriority: nextFacePriority,
    ...(isDistantEnvironmental
      ? {
          cropType: mode.cropType.includes("card")
            ? "medium-close group card crop"
            : "medium group portrait crop",
          cameraDistance: "moderate-close",
          subjectSize: "subjects occupy roughly 60-75% of image height",
          environmentPriority: "medium",
          backgroundComplexity: "moderate",
        }
      : {}),
    spacingRule: baseSpacingRule,
  };
}

function getCompositionMode(variant: number, prompt: string): CompositionMode {
  if (/slot 1 composition/iu.test(prompt)) {
    return {
      cropType: "close portrait card crop",
      cameraDistance: "close",
      facePriority: "critical",
      environmentPriority: "low",
      poseStyle: "still or gently affectionate",
      lensStyle: "natural portrait compression",
      spacingRule: "tight grouping placed low or to one side with clean greeting area",
      subjectSize: "subjects occupy roughly 65-80% of image height",
      backgroundComplexity: "simple",
    };
  }
  if (/slot 2 composition/iu.test(prompt)) {
    return {
      cropType: "medium-full card crop",
      cameraDistance: "moderate",
      facePriority: "high",
      environmentPriority: "medium",
      poseStyle: "standing or walking",
      lensStyle: "natural cinematic portrait perspective",
      spacingRule: "clear cast silhouette balanced opposite greeting space",
      subjectSize: "subjects occupy roughly 55-70% of image height",
      backgroundComplexity: "moderate",
    };
  }
  if (/slot 3 composition/iu.test(prompt)) {
    return {
      cropType: "medium anchored card crop",
      cameraDistance: "moderate-close",
      facePriority: "high",
      environmentPriority: "medium",
      poseStyle: "seated, leaning, or anchored near a prop",
      lensStyle: "moderate editorial lens compression",
      spacingRule: "stable grouping around one prop or architectural edge",
      subjectSize: "subjects occupy roughly 60-75% of image height",
      backgroundComplexity: "moderate",
    };
  }
  if (/slot 4 composition/iu.test(prompt)) {
    return {
      cropType: "environmental card crop",
      cameraDistance: "moderate-wide",
      facePriority: "medium",
      environmentPriority: "high",
      poseStyle: "simple readable pose",
      lensStyle: "natural editorial perspective without wide-angle distortion",
      spacingRule: "cast in lower third with large calm greeting area",
      subjectSize: "subjects occupy roughly 35-50% of image height",
      backgroundComplexity: "rich",
    };
  }
  if (/\b(horizontal cheek line|tight shoulder-up row|heads nearly level)\b/iu.test(prompt)) {
    return closePortraitMode("horizontal face-led grouping");
  }
  if (/\b(crosswalk|zebra crossing|street-crossing)\b/iu.test(prompt)) {
    return {
      cropType: "medium-full crosswalk walking frame",
      cameraDistance: "moderate",
      facePriority: "high",
      environmentPriority: "medium",
      poseStyle: "side-oriented cinematic walk with slight natural face turns",
      lensStyle: "moderate editorial lens compression",
      spacingRule: "evenly spaced along crosswalk stripes without overlap",
      subjectSize: "subjects occupy roughly 60-75% of image height",
      backgroundComplexity: "moderate",
    };
  }
  if (/\b(album-cover|magazine cover|negative space|crop-contrast)\b/iu.test(prompt)) {
    return {
      cropType: "graphic portrait crop",
      cameraDistance: "close-to-moderate",
      facePriority: "critical",
      environmentPriority: "low",
      poseStyle: "composed editorial stillness",
      lensStyle: "85mm-equivalent portrait compression",
      spacingRule: "tight staggered grouping with one clean negative-space field",
      subjectSize: "subjects occupy roughly 65-80% of image height",
      backgroundComplexity: "simple",
    };
  }
  if (
    /\b(seated|sitting|leaning|bench|couch|floor|table|blanket|steps|porch|rail|doorway|lounger)\b/iu.test(
      prompt,
    )
  ) {
    return {
      cropType: "medium anchored portrait crop",
      cameraDistance: "moderate-close",
      facePriority: "high",
      environmentPriority: "medium",
      poseStyle: "still seated, leaning, or clustered arrangement",
      lensStyle: "moderate editorial lens compression",
      spacingRule: "clear grouping anchored by one named prop or setting edge",
      subjectSize: "subjects occupy roughly 60-75% of image height",
      backgroundComplexity: "moderate",
    };
  }
  if (
    /\b(walking|standing|moving|mid-stride|action|candid|toss|play|passing|reaching|lifting|holding|placing|opening|gesture)\b/iu.test(
      prompt,
    )
  ) {
    return {
      cropType: "medium-full story frame",
      cameraDistance: "moderate",
      facePriority: "high",
      environmentPriority: "medium",
      poseStyle: "single clear action beat",
      lensStyle: "natural cinematic portrait perspective",
      spacingRule: "asymmetrical spacing with hands or feet visible when relevant",
      subjectSize: "subjects occupy roughly 60-75% of image height",
      backgroundComplexity: "moderate",
    };
  }
  if (
    /\b(close|tight|tighter|waist-up|chest-up|shoulder-up|shoulder|face|faces)\b/iu.test(prompt)
  ) {
    return closePortraitMode("faces and shoulders prominent");
  }
  if (
    /\b(wide|environmental|establishing|world|landscape|lower third|full room|full-room)\b/iu.test(
      prompt,
    )
  ) {
    return {
      cropType: "environmental portrait frame",
      cameraDistance: "moderate-wide",
      facePriority: "medium",
      environmentPriority: "high",
      poseStyle: "simple stable pose",
      lensStyle: "natural editorial perspective without wide-angle distortion",
      spacingRule: "clear silhouettes with foreground and background layers",
      subjectSize: "subjects occupy roughly 40-55% of image height",
      backgroundComplexity: "rich",
    };
  }

  const lanes: CompositionMode[] = [
    environmentalMode(),
    {
      cropType: "medium anchored portrait crop",
      cameraDistance: "moderate-close",
      facePriority: "high",
      environmentPriority: "medium",
      poseStyle: "still clear arrangement",
      lensStyle: "moderate editorial lens compression",
      spacingRule: "coherent grouping with one prop or setting edge",
      subjectSize: "subjects occupy roughly 60-75% of image height",
      backgroundComplexity: "moderate",
    },
    {
      cropType: "medium-full story frame",
      cameraDistance: "moderate",
      facePriority: "high",
      environmentPriority: "medium",
      poseStyle: "single clear candid action",
      lensStyle: "natural cinematic portrait perspective",
      spacingRule: "asymmetrical spacing without overlap",
      subjectSize: "subjects occupy roughly 60-75% of image height",
      backgroundComplexity: "moderate",
    },
    closePortraitMode("face-led crop contrast"),
  ];
  return lanes[variant % lanes.length];
}

function closePortraitMode(spacingRule: string): CompositionMode {
  return {
    cropType: "close portrait crop",
    cameraDistance: "close",
    facePriority: "critical",
    environmentPriority: "low",
    poseStyle: "still or subtly expressive",
    lensStyle: "85mm-equivalent portrait compression",
    spacingRule,
    subjectSize: "subjects occupy roughly 70-85% of image height",
    backgroundComplexity: "simple",
  };
}

function environmentalMode(): CompositionMode {
  return {
    cropType: "environmental portrait frame",
    cameraDistance: "moderate-wide",
    facePriority: "medium",
    environmentPriority: "high",
    poseStyle: "simple stable pose",
    lensStyle: "natural editorial perspective without wide-angle distortion",
    spacingRule: "clear silhouettes with foreground and background layers",
    subjectSize: "subjects occupy roughly 40-55% of image height",
    backgroundComplexity: "rich",
  };
}

function buildCompositionModePrompt(
  mode: CompositionMode,
  scenePressure: ScenePressure,
  subjectCount = 0,
  aspectRatio: AspectRatio = "3:2",
): string {
  const lines = [
    `Crop: ${mode.cropType}; ${mode.cameraDistance} distance; ${mode.subjectSize}.`,
    `Focus priority: ${renderFocusPriority(mode)}`,
    `Faces: ${renderFacePriority(mode.facePriority)} Maintain equal visual importance and facial readability without face overlap or occlusion.${
      subjectCount >= 3
        ? " Keep every face unobstructed and turned front or three-quarter toward the camera (no profiles, backs turned, or foreground props crossing faces)."
        : ""
    }`,
    `Environment: ${renderEnvironment(mode)}`,
    `Pose and limbs: ${mode.poseStyle}; ${renderPoseLogic(mode.poseStyle, subjectCount)}`,
    `Spacing: ${mode.spacingRule}. Avoid placing faces or hands too close to image edges.`,
  ];
  if (subjectCount >= 4 && aspectRatio === "2:3") {
    lines.push(
      "Portrait 2:3 group arrangement: arrange subjects in two staggered rows (taller adults in the back row, children, pets, or seated subjects in the front row) so every face stays large, unobstructed, and evenly lit without edge squeezing.",
    );
  }
  lines.push(
    `Lens feel: ${renderLensStyle(mode.lensStyle)}`,
    "Lighting discipline: preserve readable skin tones and facial detail.",
    `Scene pressure: ${renderScenePressure(scenePressure)}`,
  );
  return lines.join("\n");
}

function renderFocusPriority(mode: CompositionMode): string {
  if (/\bcrosswalk|walking|walk\b/iu.test(`${mode.cropType} ${mode.poseStyle}`)) {
    return "faces and front-facing eyes first, crosswalk geometry secondary.";
  }
  if (
    /\bfashion|runway|stage|editorial|portrait crop|graphic\b/iu.test(
      `${mode.cropType} ${mode.poseStyle}`,
    )
  ) {
    return "faces, posture, and wardrobe texture first.";
  }
  if (
    /\benvironmental|world|space|hangar|adventure\b/iu.test(`${mode.cropType} ${mode.poseStyle}`)
  ) {
    return "faces and silhouette readability against the environment first.";
  }
  return "faces and subject separation first, setting detail secondary.";
}

function renderFacePriority(priority: CompositionMode["facePriority"]): string {
  if (priority === "critical") {
    return "make faces the dominant readable detail with crisp expressions.";
  }
  if (priority === "high") {
    return "keep every face clearly readable without shrinking the subjects.";
  }
  return "keep faces coherent and readable while allowing more environment.";
}

function renderEnvironmentPriority(priority: CompositionMode["environmentPriority"]): string {
  if (priority === "high") {
    return "let the setting carry strong visual context while preserving subject clarity.";
  }
  if (priority === "medium") {
    return "balance setting context with subject readability.";
  }
  return "keep the setting secondary to the faces and grouping.";
}

function renderEnvironment(mode: CompositionMode): string {
  if (mode.environmentPriority === "low") {
    return "Soft atmospheric background shapes with minimal distracting detail.";
  }
  return `${renderEnvironmentPriority(mode.environmentPriority)} ${renderBackgroundComplexity(mode.backgroundComplexity)}`;
}

function renderBackgroundComplexity(complexity: CompositionMode["backgroundComplexity"]): string {
  if (complexity === "simple") {
    return "Clean uncluttered background with soft environmental detail.";
  }
  if (complexity === "moderate") {
    return "Layered environmental depth with readable but non-distracting detail.";
  }
  return "Rich cinematic environment with multiple readable depth layers; no crowding around the subjects.";
}

function renderScenePressure(pressure: ScenePressure): string {
  if (pressure === "very-high") {
    return "complex scene, keep spacing disciplined and simplify nearby background details around the subjects.";
  }
  if (pressure === "high") {
    return "dense scene, prioritize subject separation and face clarity over extra environmental detail.";
  }
  if (pressure === "medium") {
    return "balanced scene, keep environment readable without competing with the selected subjects.";
  }
  return "low-density scene, allow relaxed spacing and clean silhouettes.";
}

function renderPoseLogic(poseStyle: string, subjectCount = 0): string {
  if (/\bwalk|walking|mid-stride|action|candid|gesture|moving\b/iu.test(poseStyle)) {
    return subjectCount >= 3
      ? "natural alternating posture, readable hands, clean limb separation, crisp sharp faces."
      : "natural alternating posture, readable hands, clean limb separation, restrained motion blur.";
  }
  if (/\bseated|leaning|anchored|clustered\b/iu.test(poseStyle)) {
    return "relaxed hands, stable shoulders, no tangled arms, no hidden faces.";
  }
  return "minimal limb motion, relaxed posture, clean hand placement.";
}

function renderLensStyle(lensStyle: string): string {
  if (/\b85mm|portrait compression|portrait-compressed\b/iu.test(lensStyle)) {
    return "natural portrait compression, minimal perspective distortion, realistic facial proportions.";
  }
  if (/\bwide-angle|without wide-angle distortion\b/iu.test(lensStyle)) {
    return "natural perspective without wide-angle face or limb distortion.";
  }
  if (/\bcinematic portrait perspective\b/iu.test(lensStyle)) {
    return "slight environmental depth while preserving natural facial geometry and realistic proportions.";
  }
  return "natural editorial perspective, realistic proportions, no stretched edge anatomy.";
}

function getExpressionDirection(text: string): string {
  if (/\b(crosswalk|zebra|street-crossing|1960s|music-magazine)\b/iu.test(text)) {
    return "Calm confident expressions, natural and unforced.";
  }
  if (
    SPACE_SCENE_PATTERN.test(text) ||
    /\b(galactic|starship|hangar|adventure|guardian)\b/iu.test(text)
  ) {
    return "Subtle awe and adventurous curiosity without exaggerated acting.";
  }
  if (/\b(runway|fashion|editorial|office|luxury|stage|concert)\b/iu.test(text)) {
    return "Restrained editorial confidence with composed expressions.";
  }
  if (/\b(noughties|throwback|mall|sticker|flash|y2k|party|ball-pit)\b/iu.test(text)) {
    return "Natural playful smiles and candid warmth.";
  }
  if (/\b(royal|palace|court|ceremonial)\b/iu.test(text)) {
    return "Dignified calm expressions with gentle warmth.";
  }
  if (/\b(card|christmas|holiday|birthday|mother|father|newborn|graduation)\b/iu.test(text)) {
    return "Warm approachable expressions suited to a keepsake card.";
  }
  return "Relaxed warm expressions that fit the shot direction and setting.";
}
