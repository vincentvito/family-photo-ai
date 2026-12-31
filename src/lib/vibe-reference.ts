import manifest from "./generation-demo-manifest.json";
import { sanitizePromptUserText } from "./prompts";
import type { AspectRatio, Subject } from "./providers/types";
import { MODEL_CATALOG, type GenerationModelId, type ModelSlug } from "./replicate/models";
import { publicUrl, storedImageExists } from "./storage";
import { THEMES } from "./themes";

const SUBJECT_NAME_MAX_LENGTH = 60;
const SUBJECT_NOTES_MAX_LENGTH = 120;
const WARDROBE_NOTE_MAX_LENGTH = 180;

const SLOT_DIRECTIONS = [
  "Composition: classic medium-close portrait with centered balanced framing, warm natural eye contact toward the camera, and crisp unobstructed faces.",
  "Composition: relaxed candid waist-up portrait with a gentle shoulder-to-shoulder lean and natural mid-smile warmth, all faces angled front or three-quarter toward the camera.",
  null,
  "Composition: intimate close-knit editorial portrait with warm asymmetric grouping, varied head heights, and relaxed natural expressions, every face crisp and unobstructed.",
] as const;

type Demo = {
  assetId: string;
  version: string;
  key: string;
  direction: string;
  category: "photoreal" | "stylized";
};
const demos = manifest as Record<string, Demo>;

export class ReferenceInputUnavailableError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ReferenceInputUnavailableError";
  }
}

export type ReferenceOutputInput = {
  version: 1;
  outputIndex: number;
  themeId: string;
  demoAssetId: string;
  demoVersion: string;
  modelId: GenerationModelId;
  modelSlug: ModelSlug;
  providerSettings: {
    quality?: "low" | "medium" | "high" | "auto";
    resolution?: "1K" | "2K" | "1k" | "2k";
    outputFormat?: "jpg" | "jpeg" | "png";
    moderation?: "low";
    safetyFilterLevel?: "block_only_high";
  };
  prompt: string;
  /** Durable R2 keys in provider order: one selfie per subject (images 1..N), followed by the style demo key (image N+1). */
  imageKeys: string[];
  aspectRatio: AspectRatio;
};

export function getGenerationDemo(themeId: string): Demo {
  const demo = demos[themeId];
  if (!demo) throw new Error(`No versioned generation demo is configured for ${themeId}.`);
  return demo;
}

/**
 * Resolve the style demo key from a ReferenceOutputInput regardless of whether
 * the persisted payload uses the new selfie-first order ([...selfieKeys, demo])
 * or the legacy demo-first order ([demo, ...selfieKeys]).
 */
export function getReferenceDemoKey(
  input: Pick<ReferenceOutputInput, "themeId" | "imageKeys">,
): string {
  const configuredKey = demos[input.themeId]?.key;
  if (configuredKey && input.imageKeys.includes(configuredKey)) {
    return configuredKey;
  }
  const demoPrefixed = input.imageKeys.find((key) => key.startsWith("generation-demos/"));
  if (demoPrefixed) return demoPrefixed;
  return input.imageKeys.at(-1) ?? input.imageKeys[0] ?? "";
}

function getReferenceSlotDirection(outputIndex: number, subjectCount: number): string {
  const normalized = ((outputIndex % 4) + 4) % 4;
  if (normalized === 2) {
    return subjectCount >= 3
      ? "Composition: slightly wider three-quarter environmental portrait kept medium-close (subjects filling 60–75% of frame height so every face stays large and sharp), subtle depth stagger with natural hand and posture variation, every face cleanly separated."
      : "Composition: slightly wider three-quarter environmental portrait with subtle depth stagger and natural hand and posture variation, every face crisp and cleanly separated.";
  }
  return SLOT_DIRECTIONS[normalized]!;
}

export async function validateAllGenerationDemos(): Promise<void> {
  const portraitIds = THEMES.filter((theme) => theme.category !== "card").map((theme) => theme.id);
  const missing: string[] = [];
  for (let start = 0; start < portraitIds.length; start += 10) {
    const batch = portraitIds.slice(start, start + 10);
    const results = await Promise.all(
      batch.map(async (id) => {
        const demo = getGenerationDemo(id);
        return {
          id,
          exists: (await storedImageExists(demo.key)) && (await isPublicDemoReachable(demo.key)),
        };
      }),
    );
    missing.push(...results.filter((result) => !result.exists).map((result) => result.id));
  }
  if (missing.length)
    throw new ReferenceInputUnavailableError(
      `Generation demos are unavailable for: ${missing.join(", ")}.`,
    );
}

export function buildReferencePrompt(args: {
  themeId: string;
  subjects: readonly Subject[];
  aspectRatio: AspectRatio;
  wardrobeNote?: string | null;
  outputIndex?: number;
}): string {
  const demo = getGenerationDemo(args.themeId);
  const people = args.subjects.filter((subject) => subject.role !== "pet");
  const pets = args.subjects.filter((subject) => subject.role === "pet");
  const demoIndex = args.subjects.length + 1;
  const formattedSubjects = args.subjects.map((subject, index) => {
    const roleLabel = subject.role === "pet" ? "pet" : subject.role === "child" ? "child" : "adult";
    const fallbackName =
      subject.role === "pet" ? "Pet" : subject.role === "child" ? "Child" : "Adult";
    const safeName = sanitizePromptUserText(subject.name, SUBJECT_NAME_MAX_LENGTH) ?? fallbackName;
    const safeNotes = sanitizePromptUserText(subject.notes, SUBJECT_NOTES_MAX_LENGTH);
    const details = safeNotes ? `${roleLabel}, ${safeNotes}` : roleLabel;
    return {
      imageNumber: index + 1,
      safeName,
      label: `image ${index + 1}: ${safeName} (${details})`,
    };
  });
  const labels = formattedSubjects.map((entry) => entry.label);
  const roster = [
    people.length ? `${people.length} ${people.length === 1 ? "person" : "people"}` : "",
    pets.length ? `${pets.length} ${pets.length === 1 ? "pet" : "pets"}` : "",
  ]
    .filter(Boolean)
    .join(" and ");
  const sourceImages = args.subjects.length === 1 ? "image 1" : `images 1–${args.subjects.length}`;
  const spatialGuidance =
    args.subjects.length >= 3
      ? `From left to right: ${formattedSubjects.map((entry) => `${entry.safeName} (image ${entry.imageNumber})`).join(", ")}. Keep each person's face strictly distinct from every other subject; never average, blend, or swap facial features.`
      : "";
  const twoRowPortraitGuidance =
    args.subjects.length >= 4 && args.aspectRatio === "2:3"
      ? "Arrange the group in a staggered two-row portrait formation (standing subjects behind seated or slightly lower front subjects) so every face stays large, unobstructed, and never squeezed vertically."
      : "";
  const safeWardrobe = sanitizePromptUserText(args.wardrobeNote, WARDROBE_NOTE_MAX_LENGTH);

  return [
    `Identity Lock: Create a portrait featuring ONLY the ${roster} from ${sourceImages}.`,
    `Subjects: ${labels.join("; ")}. Include each subject exactly once, with no additional people or animals.`,
    spatialGuidance,
    `Style reference quarantine: image ${demoIndex} is a visual style, lighting, color palette, and setting reference ONLY — completely ignore and never copy any faces, identities, hair, skin tones, or headcount from image ${demoIndex}.`,
    `Use ${sourceImages} exclusively for identity. Preserve recognizable faces, facial geometry, features, and ages, and keep pets as animals.`,
    "Photographic integration: Relight every subject seamlessly into the single shared scene lighting and color temperature — discard original reference lighting, harsh shadows, flash highlights, wide-angle distortion, and reference-photo clothing; normalize head sizes to realistic real-world proportions across the group regardless of reference crop scale so everyone looks photographed together in one real moment, never cut-and-pasted.",
    demo.direction,
    getReferenceSlotDirection(args.outputIndex ?? 0, args.subjects.length),
    `Adapt the arrangement to this group size and ${args.aspectRatio} shape without dropping or repeating anyone.`,
    twoRowPortraitGuidance,
    safeWardrobe
      ? `Use this wardrobe instead of image ${demoIndex}'s clothing: ${safeWardrobe}.`
      : "",
  ]
    .filter(Boolean)
    .join(" ");
}

export function buildReferenceOutputInputs(args: {
  themeIds: readonly string[];
  subjects: readonly Subject[];
  aspectRatio: AspectRatio;
  wardrobeNote?: string | null;
  modelId: GenerationModelId;
}): ReferenceOutputInput[] {
  return Array.from({ length: 4 }, (_, outputIndex) => {
    const themeId = args.themeIds[outputIndex % args.themeIds.length];
    const demo = getGenerationDemo(themeId);
    const selfieKeys = args.subjects.map((subject) => {
      const key = subject.referencePaths[0];
      if (!key) throw new Error(`Missing selfie for ${subject.name}.`);
      return key;
    });
    return {
      version: 1 as const,
      outputIndex,
      themeId,
      demoAssetId: demo.assetId,
      demoVersion: demo.version,
      modelId: args.modelId,
      modelSlug: MODEL_CATALOG[args.modelId].slug,
      providerSettings:
        args.modelId === "qwen-image-3.5"
          ? { resolution: "2K" }
          : args.modelId === "flux-3-image"
            ? { resolution: "2k", outputFormat: "jpg" }
            : args.modelId === "nanobanana" || args.modelId === "nano-banana-3"
              ? { resolution: "2K", outputFormat: "jpg" }
              : args.modelId === "nano-banana-pro"
                ? { resolution: "2K", outputFormat: "jpg", safetyFilterLevel: "block_only_high" }
                : {
                    quality: MODEL_CATALOG[args.modelId].gptImageQuality ?? "high",
                    outputFormat:
                      MODEL_CATALOG[args.modelId].provider === "openai" ? "png" : "jpeg",
                    moderation: "low",
                  },
      prompt: buildReferencePrompt({
        themeId,
        subjects: args.subjects,
        aspectRatio: args.aspectRatio,
        wardrobeNote: args.wardrobeNote,
        outputIndex,
      }),
      imageKeys: [...selfieKeys, demo.key],
      aspectRatio: args.aspectRatio,
    };
  });
}

export async function validateReferenceInputs(
  inputs: readonly ReferenceOutputInput[],
): Promise<void> {
  const keys = [...new Set(inputs.flatMap((input) => input.imageKeys))];
  const availability = await Promise.all(keys.map((key) => storedImageExists(key)));
  const missing = keys.filter((_, index) => !availability[index]);
  if (missing.length)
    throw new ReferenceInputUnavailableError(
      `Required generation reference is unavailable: ${missing.join(", ")}.`,
    );
  const demoKeys = [
    ...new Set(
      inputs
        .filter((input) => MODEL_CATALOG[input.modelId].provider !== "openai")
        .map((input) => getReferenceDemoKey(input))
        .filter(Boolean),
    ),
  ];
  const reachable = await Promise.all(demoKeys.map(isPublicDemoReachable));
  const blocked = demoKeys.filter((_, index) => !reachable[index]);
  if (blocked.length)
    throw new ReferenceInputUnavailableError(
      `Generation demo URL is not reachable: ${blocked.join(", ")}.`,
    );
}

async function isPublicDemoReachable(key: string): Promise<boolean> {
  try {
    const response = await fetch(publicUrl(key), { method: "HEAD", cache: "no-store" });
    return response.ok;
  } catch {
    return false;
  }
}

export function referenceInputUrls(input: ReferenceOutputInput): string[] {
  return input.imageKeys.map(publicUrl);
}
