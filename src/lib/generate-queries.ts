import path from "node:path";
import { db, schema } from "@/lib/db";
import { and, eq, asc, inArray, lte, ne, sql } from "drizzle-orm";
import { safeRevalidatePath as revalidatePath } from "@/lib/revalidate";
import { z } from "zod";
import { copyStoredImage, saveGeneratedImage } from "@/lib/storage";
import {
  THEMES,
  buildCustomTheme,
  getRequiredCardTextError,
  getTheme,
  withAspectRatioOverride,
} from "@/lib/themes";
import type { Theme } from "@/lib/themes";
import { getThemeVariationPrompts } from "@/lib/theme-variations";
import { buildVibeSelectionPlan } from "@/lib/vibe-selection-plan";
import { buildGenerationPrompt } from "@/lib/prompts";
import {
  CARD_ART_STYLE_IDS,
  CARD_STYLE_SLOT_COUNT,
  DEFAULT_CARD_ART_STYLE_ID,
  buildCardArtStyleDirective,
  getCardArtStyle,
  isProCardArtStyle,
  resolveCardArtStyleSelections,
  type CardArtStyleId,
} from "@/lib/card-art-styles";
import type { AspectRatio, Subject } from "@/lib/providers/types";
import {
  buildGenerationPredictionPrompts,
  buildReferenceUrls,
  cancelPrediction,
  createGenerationPredictions,
  createReferencePredictions,
  createSavedReferencePrediction,
  createSinglePrediction,
  fetchPredictionImage,
  reconcilePrediction,
  resolvePredictionRetryContext,
  type PredictionSlot,
} from "@/lib/replicate/generate";
import {
  GENERATION_MODEL_IDS,
  MODEL_CATALOG,
  isAspectSupported,
  type GenerationModelId,
} from "@/lib/replicate/models";
import { getDefaultGenerationMethod, getDefaultModel } from "@/lib/admin-queries";
import {
  GENERATION_METHODS,
  resolveGenerationMethod,
  type GenerationMethod,
} from "@/lib/generation-method";
import {
  buildReferenceOutputInputs,
  getReferenceDemoKey,
  validateReferenceInputs,
  ReferenceInputUnavailableError,
  type ReferenceOutputInput,
} from "@/lib/vibe-reference";
import { isAdmin } from "@/lib/auth-helpers";
import { studioCutoffDate } from "@/lib/retention";
import { packIdToTier, type PackTier } from "@/lib/pricing-packs";
import { isMockModeEnabled, isPromptDebugOnlyModeEnabled } from "@/lib/runtime-flags";
import {
  getCreditBalanceWithReader,
  getCurrentSubscription,
  isActiveSubscriptionStatus,
} from "@/lib/billing-queries";
import { MAX_SHOT_SUBJECTS } from "@/lib/generation-limits";
import { isOwnedLocationReferencePath } from "@/lib/location-reference";
import { assertOpenAIConfigured } from "@/lib/openai/images";
import { OPENAI_IMAGE_SIZES, OpenAIImageInput } from "@/lib/openai/image-input";
import {
  assertOpenAIJobsReady,
  enqueueOpenAIJobs,
  scheduleOpenAIJobs,
  settleOpenAIGeneration,
} from "@/lib/openai/jobs";
import {
  GenerationProviderError,
  isProviderRateLimitError,
  publicGenerationErrorMessage,
  toPublicGenerationFailure,
} from "@/lib/generation-errors";

const AspectSchema = z.enum(["1:1", "3:2", "2:3"]);
const VARIANT_COUNT = 4;
const MAX_RETRIES_PER_SLOT = 1;
const INCOMPLETE_LAUNCH_TIMEOUT_MS = 10 * 60 * 1000;
const FREE_PREVIEW_INELIGIBLE_MESSAGE =
  "Your free preview is one-time. Add credits before starting another one.";
const FREE_PREVIEW_UNIQUE_INDEX = "generations_user_free_preview_once_idx";
type DbTransaction = Parameters<Parameters<typeof db.transaction>[0]>[0];
type DbReader = typeof db | DbTransaction;

export class PreviewUnlockExpiredError extends Error {
  constructor() {
    super("This preview has expired.");
    this.name = "PreviewUnlockExpiredError";
  }
}

const CustomVibeSchema = z.object({
  description: z.string().trim().min(4).max(800),
  aspectRatio: AspectSchema,
});

const ModelIdSchema = z.enum(GENERATION_MODEL_IDS as [GenerationModelId, ...GenerationModelId[]]);
const MethodSchema = z.enum(GENERATION_METHODS);
const OutputTypeSchema = z.enum(["photoshoot", "card"]);
const CardArtStyleIdSchema = z.enum([...CARD_ART_STYLE_IDS] as [
  CardArtStyleId,
  ...CardArtStyleId[],
]);
const CardSlotStyleSchema = z.union([CardArtStyleIdSchema, z.literal("default")]);

async function markGenerationErrorAndRefundCredit(generationId: string, error: unknown) {
  const errorMessage = toPublicGenerationFailure(error);
  console.error(`Generation ${generationId} failed`, error);
  await db.transaction(async (tx) => {
    await tx
      .update(schema.generations)
      .set({
        status: "error",
        errorMessage,
      })
      .where(eq(schema.generations.id, generationId));

    await tx.delete(schema.creditUsages).where(eq(schema.creditUsages.generationId, generationId));
  });
}

const StartGenerationInput = z
  .object({
    themeId: z.string().min(1).optional(),
    themeIds: z.array(z.string().min(1)).min(1).max(VARIANT_COUNT).optional(),
    customVibe: CustomVibeSchema.optional(),
    outputType: OutputTypeSchema.optional(),
    wardrobeNote: z.string().trim().max(240).nullable().optional(),
    cardText: z.string().trim().max(120).nullable().optional(),
    locationReferencePath: z.string().trim().min(1).nullable().optional(),
    /** Canned-theme shape override. Ignored when customVibe is set. */
    aspectOverride: AspectSchema.nullable().optional(),
    /** Admin-only override of the runtime default model. Non-admins are ignored. */
    modelId: ModelIdSchema.optional(),
    /** Admin-only per-shoot method override. */
    generationMethod: MethodSchema.optional(),
    /** Admin-only complete provider prompts, one for each output. */
    adminPromptOverrides: z
      .array(
        z
          .string()
          .min(1)
          .max(12000)
          .refine((value) => value.trim().length > 0),
      )
      .length(VARIANT_COUNT)
      .optional(),
    /** Optional per-shoot roster filter. When omitted, the full roster is used. */
    subjectIds: z.array(z.string().min(1)).min(1).optional(),
    /** Card-only art treatment: one default plus optional per-output overrides. */
    cardArtStyles: z
      .object({
        defaultStyleId: CardArtStyleIdSchema.default(DEFAULT_CARD_ART_STYLE_ID),
        slotStyleIds: z.array(CardSlotStyleSchema).length(CARD_STYLE_SLOT_COUNT).optional(),
      })
      .optional(),
  })
  .refine(
    (v) => !!v.themeId || !!v.themeIds?.length || !!v.customVibe,
    "Pick a vibe or describe your own.",
  );

export async function startGeneration(
  input: z.infer<typeof StartGenerationInput>,
  actor: { userId: string },
  options?: {
    previewOnly?: boolean;
    resolveAdmin?: () => Promise<boolean>;
    copyImage?: typeof copyStoredImage;
    enqueueOpenAIJobs?: typeof enqueueOpenAIJobs;
    scheduleOpenAIJobs?: typeof scheduleOpenAIJobs;
  },
) {
  const parsed = StartGenerationInput.parse(input);
  const admin = await (options?.resolveAdmin ?? isAdmin)();
  if (options?.previewOnly && !admin) throw new Error("Admin only");
  if (parsed.adminPromptOverrides && !admin) throw new Error("Admin only");
  if (
    parsed.locationReferencePath &&
    !isOwnedLocationReferencePath(parsed.locationReferencePath, actor.userId)
  ) {
    throw new Error("Invalid location reference.");
  }
  const requestedThemeIds = parsed.themeIds?.length
    ? parsed.themeIds
    : parsed.themeId
      ? [parsed.themeId]
      : [];
  const photoshootCatalog = THEMES.filter((catalogTheme) => catalogTheme.category !== "card");
  const selectionIsCard = requestedThemeIds.some((id) => {
    const t = THEMES.find((entry) => entry.id === id);
    return t?.category === "card";
  });
  const planCatalog = selectionIsCard ? THEMES : photoshootCatalog;
  const vibePlan = parsed.customVibe ? [] : buildVibeSelectionPlan(requestedThemeIds, planCatalog);
  if (!parsed.customVibe && vibePlan.length === 0) {
    throw new Error("Pick a valid vibe.");
  }

  let theme: Theme = parsed.customVibe
    ? buildCustomTheme({
        description: parsed.customVibe.description,
        aspectRatio: parsed.customVibe.aspectRatio,
      })
    : getTheme(vibePlan[0]?.themeId ?? parsed.themeId!);

  if (!parsed.customVibe && parsed.aspectOverride) {
    theme = { ...theme, aspectRatio: parsed.aspectOverride };
  }
  const outputType = parsed.outputType ?? (theme.category === "card" ? "card" : "photoshoot");
  if (outputType === "card" && parsed.themeIds && parsed.themeIds.length > 1) {
    throw new Error("Choose one card layout to create a card.");
  }
  if (outputType === "card" && (parsed.customVibe || theme.category !== "card")) {
    throw new Error("Choose a card layout to create a card.");
  }
  if (outputType === "photoshoot" && theme.category === "card") {
    throw new Error("Choose card output before using a card layout.");
  }
  const cardTextError = getRequiredCardTextError(theme, parsed.cardText ?? null);
  if (cardTextError) {
    throw new Error(cardTextError);
  }

  const roster = await loadRosterAsSubjects(actor.userId, parsed.subjectIds);
  if (parsed.subjectIds && parsed.subjectIds.length > MAX_SHOT_SUBJECTS) {
    throw new Error(`Choose up to ${MAX_SHOT_SUBJECTS} people or pets for one shot.`);
  }
  if (roster.length === 0) {
    if (parsed.subjectIds && parsed.subjectIds.length > 0) {
      throw new Error("Pick at least one person or pet with a reference photo.");
    }
    throw new Error("My Family is empty. Add at least one person with a reference photo.");
  }
  const withReference = roster.filter((subject) => subject.referencePaths.length > 0);
  if (withReference.length === 0) {
    throw new Error("Pick at least one person or pet with a reference photo.");
  }
  if (!parsed.subjectIds && roster.length > MAX_SHOT_SUBJECTS) {
    throw new Error(`Choose up to ${MAX_SHOT_SUBJECTS} people or pets for one shot.`);
  }
  const missingReferences = roster.filter((subject) => subject.referencePaths.length === 0);
  if (missingReferences.length > 0 && !parsed.subjectIds) {
    throw new Error(
      `Add one reference photo for ${missingReferences.map((subject) => subject.name).join(", ")} before starting the shoot.`,
    );
  }
  // When the user picked subjects explicitly, silently drop those without a
  // reference photo rather than blocking the shoot — the selector already
  // surfaces missing-reference state to them.
  const effectiveRoster = parsed.subjectIds ? withReference : roster;
  if (effectiveRoster.length > MAX_SHOT_SUBJECTS) {
    throw new Error(`Choose up to ${MAX_SHOT_SUBJECTS} people or pets for one shot.`);
  }
  const orderedRoster = parsed.subjectIds
    ? [...effectiveRoster].sort(
        (left, right) =>
          parsed.subjectIds!.indexOf(left.personId) - parsed.subjectIds!.indexOf(right.personId),
      )
    : effectiveRoster;

  if (
    !parsed.customVibe &&
    !parsed.aspectOverride &&
    outputType === "photoshoot" &&
    orderedRoster.length >= 4 &&
    theme.aspectRatio === "2:3"
  ) {
    theme = applyThemeAspectOverride(theme, "3:2");
  }

  const cardArtStyleIds =
    outputType === "card"
      ? resolveCardArtStyleSelections(
          parsed.cardArtStyles?.defaultStyleId ?? DEFAULT_CARD_ART_STYLE_ID,
          parsed.cardArtStyles?.slotStyleIds,
          VARIANT_COUNT,
        )
      : null;

  if (cardArtStyleIds?.some(isProCardArtStyle)) {
    const subscription = await getCurrentSubscription(actor.userId);
    if (!isActiveSubscriptionStatus(subscription?.status)) {
      throw new Error("Subscribe to FamilyShoot Pro to use premium card style presets.");
    }
  }

  const plannedThemes =
    !parsed.customVibe && outputType === "photoshoot" && vibePlan.length > 0
      ? vibePlan.map((slot) => applyThemeAspectOverride(getTheme(slot.themeId), theme.aspectRatio))
      : [theme];
  if (orderedRoster.some((subject) => subject.role === "pet")) {
    const unsupported = plannedThemes.find((plannedTheme) => plannedTheme.supportsPets === false);
    if (unsupported) {
      throw new Error(
        `${unsupported.name} doesn't support pets. Deselect pets or pick another vibe.`,
      );
    }
  }
  const modelId = await resolveModelId(parsed.modelId, admin);
  const eligiblePortrait = !parsed.customVibe && outputType === "photoshoot";
  const generationMethod: GenerationMethod = resolveGenerationMethod({
    eligiblePortrait,
    admin,
    requested: parsed.generationMethod,
    appDefault: eligiblePortrait ? await getDefaultGenerationMethod() : "current-prompt",
  });
  let referenceInputs =
    generationMethod === "vibe-reference"
      ? buildReferenceOutputInputs({
          themeIds: plannedThemes.map((plannedTheme) => plannedTheme.id),
          subjects: orderedRoster,
          aspectRatio: theme.aspectRatio,
          wardrobeNote: parsed.wardrobeNote,
          modelId,
        })
      : null;
  if (referenceInputs) {
    const maxImages = maxReferenceImagesForModel(modelId);
    if (referenceInputs.some((input) => input.imageKeys.length > maxImages)) {
      throw new Error(
        `Vibe image reference supports up to ${maxImages - 1} selected subjects with this model (plus one demo).`,
      );
    }
    await validateReferenceInputs(referenceInputs);
  }
  let prompt =
    referenceInputs?.[0].prompt ??
    buildGenerationPrompt(theme, orderedRoster, parsed.wardrobeNote, parsed.cardText ?? null, {
      locationReferencePath: parsed.locationReferencePath ?? null,
    });
  let slotPrompts =
    referenceInputs?.map((input) => input.prompt) ??
    plannedThemes.map((plannedTheme) =>
      buildGenerationPrompt(
        plannedTheme,
        orderedRoster,
        parsed.wardrobeNote,
        parsed.cardText ?? null,
        { locationReferencePath: parsed.locationReferencePath ?? null },
      ),
    );
  const variationPrompts = referenceInputs
    ? []
    : buildLaunchVariationPrompts({
        themes: plannedThemes,
        cardArtStyleIds,
      });

  if (!isAspectSupported(modelId, theme.aspectRatio)) {
    const supported = MODEL_CATALOG[modelId].supportedAspectRatios.join(", ");
    throw new Error(
      `${MODEL_CATALOG[modelId].label} doesn't support ${theme.aspectRatio} — pick one of ${supported}.`,
    );
  }

  if ((parsed.adminPromptOverrides || options?.previewOnly) && !eligiblePortrait) {
    throw new Error("Prompt edits apply only to built-in portrait vibes.");
  }
  const finalPrompts =
    referenceInputs?.map((entry) => entry.prompt) ??
    buildGenerationPredictionPrompts({
      basePrompt: prompt,
      slotPrompts,
      aspectRatio: theme.aspectRatio,
      variants: VARIANT_COUNT,
      variationPrompts,
      subjects: orderedRoster,
    });
  if (options?.previewOnly) {
    return { generationId: "preview-only", prompts: finalPrompts, generationMethod };
  }
  if (parsed.adminPromptOverrides) {
    const edited = parsed.adminPromptOverrides;
    prompt = edited[0];
    slotPrompts = edited;
    if (referenceInputs) {
      referenceInputs = referenceInputs.map((entry, index) => ({
        ...entry,
        prompt: edited[index],
      }));
    }
  }

  if (isPromptDebugOnlyModeEnabled()) {
    const prompts =
      parsed.adminPromptOverrides ??
      referenceInputs?.map((input) => input.prompt) ??
      buildGenerationPredictionPrompts({
        basePrompt: prompt,
        slotPrompts,
        aspectRatio: theme.aspectRatio,
        variants: VARIANT_COUNT,
        variationPrompts,
        subjects: orderedRoster,
      });
    console.log(
      [
        "",
        "================ PROMPT_DEBUG_ONLY: generation skipped ================",
        `themeId=${theme.id}`,
        `modelId=${modelId}`,
        `aspectRatio=${theme.aspectRatio}`,
        `subjects=${orderedRoster.length}`,
        ...prompts.flatMap((finalPrompt, index) => [
          "",
          `--- VARIANT ${index + 1} ---`,
          finalPrompt,
        ]),
        "======================================================================",
        "",
      ].join("\n"),
    );
    return {
      generationId: "prompt-debug-only",
      debugPromptsOnly: true,
      prompts,
    };
  }

  if (isMockModeEnabled()) {
    return startMockGeneration({
      theme,
      plannedThemes,
      cardArtStyleIds,
      prompt,
      roster: orderedRoster,
      input: parsed,
      actor,
      modelId,
      generationMethod,
      referenceInputs,
    });
  }

  const directModel = MODEL_CATALOG[modelId].openaiModel;
  const directInputs = directModel
    ? (parsed.adminPromptOverrides ?? finalPrompts).map((finalPrompt, index) => ({
        themeId: plannedThemes[index % plannedThemes.length]?.id ?? theme.id,
        artStyleId: cardArtStyleIds?.[index],
        input: OpenAIImageInput.parse({
          version: 1,
          model: directModel,
          quality: MODEL_CATALOG[modelId].gptImageQuality ?? "high",
          size: OPENAI_IMAGE_SIZES[theme.aspectRatio],
          outputFormat: "png",
          moderation: "low",
          prompt: finalPrompt,
          imageKeys: referenceInputs?.[index].imageKeys ?? [
            ...orderedRoster.flatMap((subject) => subject.referencePaths),
            ...(parsed.locationReferencePath ? [parsed.locationReferencePath] : []),
          ],
        }),
      }))
    : null;
  if (directInputs) {
    assertOpenAIConfigured();
    await assertOpenAIJobsReady();
  }

  const generation = await createGenerationRecord({
    values: {
      themeId: theme.id,
      prompt,
      providerId: directInputs ? "openai" : modelId,
      userId: actor.userId,
      status: "pending",
      subjectSnapshot: JSON.stringify(orderedRoster),
      wardrobeNote: parsed.wardrobeNote ?? null,
      cardText: parsed.cardText ?? null,
      aspectRatio: theme.aspectRatio,
      locationReferencePath: parsed.locationReferencePath ?? null,
      customVibeDescription: parsed.customVibe?.description ?? null,
      model: modelId,
      generationMethod,
      referenceInputs: referenceInputs ? JSON.stringify(referenceInputs) : null,
    },
    userId: actor.userId,
  });

  if (directInputs) {
    try {
      await (options?.enqueueOpenAIJobs ?? enqueueOpenAIJobs)(generation.id, directInputs);
    } catch (error) {
      await markGenerationErrorAndRefundCredit(generation.id, error);
      throw new GenerationProviderError();
    }
    (options?.scheduleOpenAIJobs ?? scheduleOpenAIJobs)(generation.id);
    return { generationId: generation.id };
  }

  const persistSlot = (slot: PredictionSlot, slotIndex: number) =>
    persistGenerationPredictionSlot(generation.id, {
      ...slot,
      slotIndex,
      themeId: plannedThemes[slotIndex % plannedThemes.length]?.id ?? theme.id,
      ...(cardArtStyleIds?.[slotIndex] ? { artStyleId: cardArtStyleIds[slotIndex] } : {}),
    });

  await (
    referenceInputs
      ? (async () => {
          const preserved = await preserveReferenceSelfies(
            generation.id,
            referenceInputs,
            options?.copyImage,
          );
          await db
            .update(schema.generations)
            .set({ referenceInputs: JSON.stringify(preserved) })
            .where(eq(schema.generations.id, generation.id));
          return createReferencePredictions(preserved, persistSlot);
        })()
      : (async () => {
          const preserved = await preserveSubjectReferences(
            generation.id,
            orderedRoster,
            parsed.locationReferencePath ?? null,
            options?.copyImage,
          );
          await db
            .update(schema.generations)
            .set({
              subjectSnapshot: JSON.stringify(preserved.subjects),
              ...(preserved.locationReferencePath !== null
                ? { locationReferencePath: preserved.locationReferencePath }
                : {}),
            })
            .where(eq(schema.generations.id, generation.id));
          return createGenerationPredictions(
            {
              prompt,
              slotPrompts,
              aspectRatio: theme.aspectRatio,
              subjects: preserved.subjects,
              locationReferencePath: preserved.locationReferencePath,
              variants: VARIANT_COUNT,
              variationPrompts,
              modelId,
              exactPrompts: Boolean(parsed.adminPromptOverrides),
            },
            persistSlot,
          );
        })()
  ).catch(async (error) => {
    await markGenerationErrorAndRefundCredit(generation.id, error);
    throw new GenerationProviderError();
  });

  return { generationId: generation.id };
}

export async function previewGenerationPrompts(
  input: unknown,
  actor: { userId: string },
  options?: { resolveAdmin?: () => Promise<boolean> },
) {
  const result = await startGeneration(input as z.infer<typeof StartGenerationInput>, actor, {
    previewOnly: true,
    resolveAdmin: options?.resolveAdmin,
  });
  if (!("prompts" in result)) throw new Error("Could not preview prompts.");
  return { prompts: result.prompts, generationMethod: result.generationMethod };
}

async function persistGenerationPredictionSlot(generationId: string, slot: PredictionSlot) {
  const [saved] = await db
    .update(schema.generations)
    .set({
      // Each provider request finishes independently. Append under PostgreSQL's
      // row lock so concurrent replies cannot overwrite another prediction ID.
      replicatePredictionIds: sql`(coalesce(${schema.generations.replicatePredictionIds}, '[]')::jsonb || ${JSON.stringify([slot])}::jsonb)::text`,
    })
    .where(and(eq(schema.generations.id, generationId), eq(schema.generations.status, "pending")))
    .returning({ id: schema.generations.id });
  if (!saved) throw new Error("Generation stopped before the provider job could be saved.");
}

export async function preserveReferenceSelfies(
  generationId: string,
  inputs: readonly ReferenceOutputInput[],
  copyImage: typeof copyStoredImage = copyStoredImage,
): Promise<ReferenceOutputInput[]> {
  const first = inputs[0];
  if (!first) return [];
  const firstDemoKey = getReferenceDemoKey(first);
  const selfieKeys = [...new Set(first.imageKeys.filter((key) => key !== firstDemoKey))];
  const copiedByKey = new Map<string, string>();
  await Promise.all(
    selfieKeys.map(async (key, index) => {
      const extension = path.extname(key) || ".jpg";
      const destination = `generations/${generationId}/references/subject-${index + 1}${extension}`;
      await copyImage(key, destination);
      copiedByKey.set(key, destination);
    }),
  );
  return inputs.map((input) => {
    const demoKey = getReferenceDemoKey(input);
    return {
      ...input,
      imageKeys: input.imageKeys.map((key) =>
        key === demoKey ? key : (copiedByKey.get(key) ?? key),
      ),
    };
  });
}

export async function preserveSubjectReferences(
  generationId: string,
  subjects: readonly Subject[],
  locationReferencePath: string | null = null,
  copyImage: typeof copyStoredImage = copyStoredImage,
): Promise<{ subjects: Subject[]; locationReferencePath: string | null }> {
  const copiedByKey = new Map<string, Promise<string>>();
  const copyOnce = (key: string, destination: string): Promise<string> => {
    const existing = copiedByKey.get(key);
    if (existing) return existing;
    const pending = copyImage(key, destination).then(() => destination);
    copiedByKey.set(key, pending);
    return pending;
  };

  const preservedSubjects = await Promise.all(
    subjects.map(async (subject, subjectIndex) => {
      const referencePaths = await Promise.all(
        subject.referencePaths.map((key, refIndex) => {
          const extension = path.extname(key) || ".jpg";
          const destination = `generations/${generationId}/references/subject-${subjectIndex + 1}-${refIndex + 1}${extension}`;
          return copyOnce(key, destination);
        }),
      );
      return { ...subject, referencePaths };
    }),
  );

  const preservedLocationPath = locationReferencePath
    ? await copyOnce(
        locationReferencePath,
        `generations/${generationId}/references/location${path.extname(locationReferencePath) || ".jpg"}`,
      )
    : null;

  return {
    subjects: preservedSubjects,
    locationReferencePath: preservedLocationPath,
  };
}

/**
 * Maximum number of reference images (demo + subject selfies) allowed per
 * vibe-reference request. Nano Banana models publish 14; other models use a
 * conservative 10-image app limit.
 */
export function maxReferenceImagesForModel(modelId: GenerationModelId): number {
  return modelId === "nanobanana" || modelId === "nano-banana-3" || modelId === "nano-banana-pro"
    ? 14
    : 10;
}

/**
 * Pick the model for this shoot. Admins may override per-shoot via the input;
 * everyone else falls back to the admin-configured default.
 */
async function resolveModelId(
  requested: GenerationModelId | undefined,
  admin: boolean,
): Promise<GenerationModelId> {
  if (requested && admin) return requested;
  return getDefaultModel();
}

function buildLaunchVariationPrompts({
  themes,
  cardArtStyleIds,
}: {
  themes: readonly Theme[];
  cardArtStyleIds: readonly CardArtStyleId[] | null;
}): string[] {
  const baseVariations =
    themes.length === 1
      ? getThemeVariationPrompts(themes[0].id, themes[0].category)
      : themes.map((theme, index) => {
          const themeVariations = getThemeVariationPrompts(theme.id, theme.category);
          return themeVariations[index % themeVariations.length];
        });
  if (!cardArtStyleIds) return [...baseVariations];

  return Array.from({ length: VARIANT_COUNT }, (_, index) => {
    const style = getCardArtStyle(cardArtStyleIds[index] ?? DEFAULT_CARD_ART_STYLE_ID);
    return buildCardVariationPrompt({
      slotIndex: index,
      layoutPrompt: baseVariations[index % baseVariations.length],
      styleDirective: buildCardArtStyleDirective(style),
    });
  });
}

function applyThemeAspectOverride(theme: Theme, aspectRatio: AspectRatio): Theme {
  return withAspectRatioOverride(theme, aspectRatio);
}

function buildCardVariationPrompt({
  slotIndex,
  layoutPrompt,
  styleDirective,
}: {
  slotIndex: number;
  layoutPrompt: string;
  styleDirective: string;
}) {
  const slotCommands = [
    "Slot 1 composition: make a close portrait card. Subject occupies the lower-left or lower-center area, face prominent, greeting text in a large clean upper area.",
    "Slot 2 composition: make a standing or walking card. Show three-quarter or full-body posture, more environment, and greeting text on the opposite side.",
    "Slot 3 composition: make a seated or leaning card. Use a bench, railing, doorway, table or foreground flowers as the visual anchor, with a medium crop and readable faces.",
    "Slot 4 composition: make a wide environmental card. Subject is smaller in the lower third, more occasion setting is visible, large calm negative space for the greeting.",
  ];

  return [
    slotCommands[slotIndex] ?? slotCommands[0],
    `Theme-specific layout: ${layoutPrompt}`,
    styleDirective,
  ].join(" ");
}

export async function getGenerationState(generationId: string, userId: string) {
  const [generation] = await db
    .select()
    .from(schema.generations)
    .where(and(eq(schema.generations.id, generationId), eq(schema.generations.userId, userId)))
    .limit(1);

  if (!generation) return null;
  if (generation.createdAt < studioCutoffDate(new Date(), generation.packTier)) return null;

  if (generation.status === "pending") {
    if (generation.providerId === "openai") {
      await settleOpenAIGeneration(generation.id);
      scheduleOpenAIJobs(generation.id);
    } else {
      await reconcileGeneration(generation);
    }
  }

  const [[refreshed], images, isUnlocked] = await Promise.all([
    db
      .select()
      .from(schema.generations)
      .where(and(eq(schema.generations.id, generationId), eq(schema.generations.userId, userId)))
      .limit(1),
    db
      .select()
      .from(schema.images)
      .where(eq(schema.images.generationId, generationId))
      .orderBy(asc(schema.images.createdAt)),
    isGenerationUnlocked(generationId, userId),
  ]);

  const currentGeneration = refreshed ?? generation;
  return {
    generation: {
      ...currentGeneration,
      errorMessage: publicGenerationErrorMessage(
        currentGeneration.status,
        currentGeneration.errorMessage,
      ),
    },
    images: pickChainHeads(images),
    isPreview: Boolean(currentGeneration.freePreview) && !isUnlocked,
  };
}

/**
 * Collapse refinement chains to their latest version. Each original variant
 * (`parentImageId === null`) becomes one slot in the returned list, occupied
 * by the most recent descendant in its chain. Order matches the originals'
 * createdAt so slot positions stay stable across refines.
 */
function pickChainHeads(images: schema.Image[]): schema.Image[] {
  const headByRoot = new Map<string, schema.Image>();
  const originalOrder = new Map<string, number>();
  for (const img of images) {
    if (img.parentImageId === null) originalOrder.set(img.id, img.createdAt.getTime());
    const key = img.rootImageId ?? img.id;
    const existing = headByRoot.get(key);
    if (!existing || existing.createdAt < img.createdAt) headByRoot.set(key, img);
  }
  return Array.from(headByRoot.values()).sort((a, b) => {
    const aRoot = a.rootImageId ?? a.id;
    const bRoot = b.rootImageId ?? b.id;
    return (originalOrder.get(aRoot) ?? 0) - (originalOrder.get(bRoot) ?? 0);
  });
}

/**
 * Walk every slot tied to this generation, fetch its current Replicate state,
 * and persist new images / retry failures. Idempotent: the unique
 * replicate_prediction_id index guards against double-inserts when polling
 * races with itself. Failed slots get one auto-retry before being marked
 * permanently failed.
 */
async function reconcileGeneration(generation: typeof schema.generations.$inferSelect) {
  const slots = parseSlots(generation.replicatePredictionIds);
  if (slots.length < VARIANT_COUNT) {
    await recoverIncompleteLaunch(generation);
    return;
  }

  const predictionIds = slots.map((s) => s.id);
  const existing = await db
    .select({ predictionId: schema.images.replicatePredictionId })
    .from(schema.images)
    .where(
      predictionIds.length > 0
        ? inArray(schema.images.replicatePredictionId, predictionIds)
        : undefined,
    );
  const completed = new Set(existing.map((e) => e.predictionId).filter(Boolean) as string[]);

  let mutatedSlots = false;
  let completedNow = 0;
  const finalErrors: string[] = [];

  await Promise.all(
    slots.map(async (slot, slotIndex) => {
      if (completed.has(slot.id)) return;
      try {
        const result = await reconcilePrediction(slot.id);

        if (result.status === "succeeded") {
          const { buffer, mimeType } = await fetchPredictionImage(result.outputUrl);
          const saved = await saveGeneratedImage(
            buffer,
            generation.id,
            mimeType === "image/png" ? "png" : "jpg",
          );
          await db
            .insert(schema.images)
            .values({
              generationId: generation.id,
              fileName: saved.fileName,
              width: saved.width,
              height: saved.height,
              aspectRatio: generation.aspectRatio ?? "3:2",
              replicatePredictionId: slot.id,
              themeId: slot.themeId ?? generation.themeId,
              artStyleId: slot.artStyleId ?? null,
            })
            .onConflictDoNothing({ target: schema.images.replicatePredictionId });
          completedNow += 1;
          return;
        }

        if (result.status === "failed" || result.status === "canceled") {
          if (slot.retries < MAX_RETRIES_PER_SLOT) {
            const newId = await retrySlot(generation, slotIndex, slot);
            slots[slotIndex] = { ...slot, id: newId, retries: slot.retries + 1 };
            mutatedSlots = true;
          } else {
            finalErrors.push(result.error);
          }
        }
        // status === "starting" | "processing": leave for next poll
      } catch (error) {
        if (error instanceof ReferenceInputUnavailableError) {
          finalErrors.push(error.message);
          console.error(
            `reconcileGeneration: saved reference is missing for slot ${slot.id}`,
            error,
          );
          return;
        }
        if (isProviderRateLimitError(error)) {
          finalErrors.push(toPublicGenerationFailure(error));
          console.error(`reconcileGeneration: provider rejected retry for slot ${slot.id}`, error);
          return;
        }
        // Network / R2 / db errors don't burn the retry budget — try again next poll.
        console.warn(`reconcileGeneration: slot ${slot.id} threw, will retry next poll`, error);
      }
    }),
  );

  if (mutatedSlots) {
    await db
      .update(schema.generations)
      .set({ replicatePredictionIds: JSON.stringify(slots) })
      .where(eq(schema.generations.id, generation.id));
  }

  const succeededTotal = completed.size + completedNow;
  const settled = succeededTotal + finalErrors.length;
  if (settled >= slots.length) {
    if (succeededTotal > 0) {
      await db
        .update(schema.generations)
        .set({ status: "done" })
        .where(eq(schema.generations.id, generation.id));
    } else {
      await markGenerationErrorAndRefundCredit(
        generation.id,
        finalErrors[0] ?? new Error("All variants failed"),
      );
    }
    revalidatePath(`/studio/generate/${generation.id}`);
  } else if (completedNow > 0 || mutatedSlots) {
    revalidatePath(`/studio/generate/${generation.id}`);
  }
}

async function recoverIncompleteLaunch(generation: typeof schema.generations.$inferSelect) {
  const cutoff = new Date(Date.now() - INCOMPLETE_LAUNCH_TIMEOUT_MS);
  if (generation.createdAt > cutoff) return false;

  const [stopped] = await db.transaction(async (tx) => {
    const rows = await tx
      .update(schema.generations)
      .set({
        status: "error",
        errorMessage: toPublicGenerationFailure(new GenerationProviderError()),
      })
      .where(
        and(
          eq(schema.generations.id, generation.id),
          eq(schema.generations.status, "pending"),
          lte(schema.generations.createdAt, cutoff),
          sql`jsonb_array_length(coalesce(${schema.generations.replicatePredictionIds}, '[]')::jsonb) < ${VARIANT_COUNT}`,
        ),
      )
      .returning({ predictionIds: schema.generations.replicatePredictionIds });
    if (rows.length > 0) {
      await tx
        .delete(schema.creditUsages)
        .where(eq(schema.creditUsages.generationId, generation.id));
    }
    return rows;
  });
  if (!stopped) return false;

  const slots = parseSlots(stopped.predictionIds);
  await Promise.allSettled(slots.map((slot) => cancelPrediction(slot.id)));
  console.error(
    `Generation ${generation.id} stopped with ${slots.length} of ${VARIANT_COUNT} jobs saved; credit refunded.`,
  );
  revalidatePath(`/studio/generate/${generation.id}`);
  return true;
}

/** Reconcile launch gaps when a customer returns to the album or support runs a sweep. */
export async function listStaleIncompleteLaunches(userId?: string) {
  const cutoff = new Date(Date.now() - INCOMPLETE_LAUNCH_TIMEOUT_MS);
  return db
    .select()
    .from(schema.generations)
    .where(
      and(
        userId ? eq(schema.generations.userId, userId) : undefined,
        eq(schema.generations.status, "pending"),
        ne(schema.generations.providerId, "openai"),
        lte(schema.generations.createdAt, cutoff),
        sql`jsonb_array_length(coalesce(${schema.generations.replicatePredictionIds}, '[]')::jsonb) < ${VARIANT_COUNT}`,
      ),
    );
}

export async function recoverStaleIncompleteLaunches(userId?: string) {
  const pending = await listStaleIncompleteLaunches(userId);
  const recovered = await Promise.all(pending.map(recoverIncompleteLaunch));
  return recovered.filter(Boolean).length;
}

async function retrySlot(
  generation: typeof schema.generations.$inferSelect,
  slotIndex: number,
  slot: PredictionSlot,
): Promise<string> {
  if (generation.generationMethod === "vibe-reference") {
    const inputs = JSON.parse(generation.referenceInputs ?? "[]") as ReferenceOutputInput[];
    const saved = inputs[slot.referenceInputIndex ?? slotIndex];
    if (!saved || saved.version !== 1)
      throw new ReferenceInputUnavailableError("Saved reference inputs are missing.");
    await validateReferenceInputs([saved]);
    return createSavedReferencePrediction(saved);
  }
  const subjects = JSON.parse(generation.subjectSnapshot) as Subject[];
  const imageUrls = buildReferenceUrls(subjects, generation.locationReferencePath);
  const modelId = (
    GENERATION_MODEL_IDS.includes(generation.model as GenerationModelId)
      ? generation.model
      : "gpt-image-2"
  ) as GenerationModelId;
  const retryContext = resolvePredictionRetryContext(slot, generation);
  return createSinglePrediction({
    modelId,
    basePrompt: retryContext.basePrompt,
    variantIndex: slotIndex,
    aspectRatio: (generation.aspectRatio ?? "3:2") as AspectRatio,
    variationPrompt: slot.variationPrompt,
    variationPrompts: getRetryVariationPrompts(retryContext.themeId),
    imageUrls,
    subjects,
    exactPrompt: slot.exactPrompt,
  });
}

function getRetryVariationPrompts(themeId: string) {
  try {
    const theme = getTheme(themeId);
    return getThemeVariationPrompts(theme.id, theme.category);
  } catch {
    return undefined;
  }
}

/**
 * Parse the slots column. Accepts both new-shape `{id, retries}[]` and the
 * legacy `string[]` shape from earlier test runs (treated as retries=0).
 */
function parseSlots(raw: string | null): PredictionSlot[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .flatMap((entry): PredictionSlot[] => {
        if (typeof entry === "string") return [{ id: entry, retries: 0 }];
        if (entry && typeof entry === "object" && typeof entry.id === "string") {
          const slot: PredictionSlot = {
            id: entry.id,
            retries: typeof entry.retries === "number" ? entry.retries : 0,
          };
          if (typeof entry.variationPrompt === "string") {
            slot.variationPrompt = entry.variationPrompt;
          }
          if (typeof entry.basePrompt === "string") slot.basePrompt = entry.basePrompt;
          if (entry.exactPrompt === true) slot.exactPrompt = true;
          if (typeof entry.themeId === "string") slot.themeId = entry.themeId;
          if (typeof entry.artStyleId === "string") slot.artStyleId = entry.artStyleId;
          if (typeof entry.referenceInputIndex === "number")
            slot.referenceInputIndex = entry.referenceInputIndex;
          if (typeof entry.slotIndex === "number") slot.slotIndex = entry.slotIndex;
          return [slot];
        }
        return [];
      })
      .sort((left, right) => (left.slotIndex ?? 0) - (right.slotIndex ?? 0));
  } catch {
    return [];
  }
}

async function startMockGeneration({
  theme,
  plannedThemes,
  cardArtStyleIds,
  prompt,
  roster,
  input,
  actor,
  modelId,
  generationMethod,
  referenceInputs,
}: {
  theme: Theme;
  plannedThemes: readonly Theme[];
  cardArtStyleIds: readonly CardArtStyleId[] | null;
  prompt: string;
  roster: Subject[];
  input: z.infer<typeof StartGenerationInput>;
  actor: { userId: string };
  modelId: GenerationModelId;
  generationMethod: GenerationMethod;
  referenceInputs: ReferenceOutputInput[] | null;
}) {
  const { MockProvider } = await import("@/lib/providers/mock");
  const mock = new MockProvider();

  const generation = await createGenerationRecord({
    values: {
      themeId: theme.id,
      prompt,
      providerId: "mock",
      generationMethod,
      referenceInputs: referenceInputs ? JSON.stringify(referenceInputs) : null,
      userId: actor.userId,
      status: "pending",
      subjectSnapshot: JSON.stringify(roster),
      wardrobeNote: input.wardrobeNote ?? null,
      cardText: input.cardText ?? null,
      aspectRatio: theme.aspectRatio,
      locationReferencePath: input.locationReferencePath ?? null,
      customVibeDescription: input.customVibe?.description ?? null,
      model: modelId,
    },
    userId: actor.userId,
  });

  try {
    const result = await mock.generatePortrait({
      themeId: theme.id,
      themeBlurb: theme.blurb,
      prompt,
      aspectRatio: theme.aspectRatio,
      subjects: roster,
      wardrobeNote: input.wardrobeNote,
      cardText: input.cardText,
      generationId: generation.id,
      seedImagePath: null,
      locationReferencePath: input.locationReferencePath ?? null,
    });

    for (const [index, img] of result.images.entries()) {
      const saved = await saveGeneratedImage(
        img.buffer,
        generation.id,
        img.mimeType === "image/png" ? "png" : "jpg",
      );
      await db.insert(schema.images).values({
        generationId: generation.id,
        fileName: saved.fileName,
        width: img.width ?? saved.width,
        height: img.height ?? saved.height,
        aspectRatio: theme.aspectRatio,
        themeId: plannedThemes[index % plannedThemes.length]?.id ?? theme.id,
        artStyleId: cardArtStyleIds?.[index] ?? null,
      });
    }

    await db
      .update(schema.generations)
      .set({ status: "done" })
      .where(eq(schema.generations.id, generation.id));
  } catch (err) {
    await markGenerationErrorAndRefundCredit(generation.id, err);
    throw err;
  }

  return { generationId: generation.id };
}

async function createGenerationRecord({
  values,
  userId,
}: {
  values: typeof schema.generations.$inferInsert;
  userId: string;
}) {
  try {
    return await db.transaction(async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${userId}))`);

      let packTier: PackTier | null = null;
      const spendCredit = (await getCreditBalanceWithReader(tx, userId)) > 0;

      if (spendCredit) {
        packTier = await resolvePackTierForNextCredit(tx, userId);
      } else if (!(await canStartFreePreviewForTx(tx, userId))) {
        throw new Error(FREE_PREVIEW_INELIGIBLE_MESSAGE);
      }

      const [generation] = await tx
        .insert(schema.generations)
        .values({ ...values, packTier, freePreview: !spendCredit })
        .returning();

      if (spendCredit) {
        await tx.insert(schema.creditUsages).values({
          userId,
          generationId: generation.id,
          credits: 1,
        });
      }

      return generation;
    });
  } catch (err) {
    if (isUniqueViolation(err, FREE_PREVIEW_UNIQUE_INDEX)) {
      throw new Error(FREE_PREVIEW_INELIGIBLE_MESSAGE);
    }
    throw err;
  }
}

export async function canStartFreePreview(userId: string) {
  return canStartFreePreviewForTx(db, userId);
}

async function canStartFreePreviewForTx(tx: DbReader, userId: string) {
  const [
    previousPreview,
    previousPurchase,
    previousGrant,
    previousUsage,
    previousGiftPurchase,
    previousSubscription,
  ] = await Promise.all([
    tx
      .select({ id: schema.generations.id })
      .from(schema.generations)
      .where(
        and(
          eq(schema.generations.userId, userId),
          eq(schema.generations.freePreview, true),
          ne(schema.generations.status, "error"),
        ),
      )
      .limit(1),
    tx
      .select({ id: schema.creditTransactions.id })
      .from(schema.creditTransactions)
      .where(eq(schema.creditTransactions.userId, userId))
      .limit(1),
    tx
      .select({ id: schema.creditGrants.id })
      .from(schema.creditGrants)
      .where(eq(schema.creditGrants.userId, userId))
      .limit(1),
    tx
      .select({ id: schema.creditUsages.id })
      .from(schema.creditUsages)
      .where(eq(schema.creditUsages.userId, userId))
      .limit(1),
    tx
      .select({ id: schema.giftCodes.id })
      .from(schema.giftCodes)
      .where(eq(schema.giftCodes.buyerUserId, userId))
      .limit(1),
    tx
      .select({ id: schema.subscriptions.id })
      .from(schema.subscriptions)
      .where(eq(schema.subscriptions.userId, userId))
      .limit(1),
  ]);

  return (
    previousPreview.length === 0 &&
    previousPurchase.length === 0 &&
    previousGrant.length === 0 &&
    previousUsage.length === 0 &&
    previousGiftPurchase.length === 0 &&
    previousSubscription.length === 0
  );
}

function isUniqueViolation(err: unknown, indexName: string) {
  if (!err || typeof err !== "object") return false;
  const record = err as Record<string, unknown>;
  return (
    record.code === "23505" &&
    (record.constraint_name === indexName ||
      record.constraint === indexName ||
      String(record.message ?? "").includes(indexName))
  );
}

export async function isGenerationUnlocked(generationId: string, userId: string) {
  const rows = await db
    .select({ id: schema.creditUsages.id })
    .from(schema.creditUsages)
    .innerJoin(schema.generations, eq(schema.creditUsages.generationId, schema.generations.id))
    .where(and(eq(schema.generations.id, generationId), eq(schema.generations.userId, userId)))
    .limit(1);

  return rows.length > 0;
}

export async function unlockPreviewGeneration(generationId: string, userId: string) {
  return db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${userId}))`);

    const [generation] = await tx
      .select()
      .from(schema.generations)
      .where(and(eq(schema.generations.id, generationId), eq(schema.generations.userId, userId)))
      .limit(1);

    if (!generation) throw new Error("Preview not found.");
    if (!generation.freePreview) return { unlocked: true, alreadyUnlocked: true };
    if (generation.createdAt < studioCutoffDate(new Date(), generation.packTier)) {
      throw new PreviewUnlockExpiredError();
    }

    const [existingUsage] = await tx
      .select({ id: schema.creditUsages.id })
      .from(schema.creditUsages)
      .where(eq(schema.creditUsages.generationId, generationId))
      .limit(1);

    if (existingUsage) return { unlocked: true, alreadyUnlocked: true };

    const packTier = await resolvePackTierForNextCredit(tx, userId);

    await tx
      .update(schema.generations)
      .set({ packTier })
      .where(eq(schema.generations.id, generationId));

    await tx.insert(schema.creditUsages).values({
      userId,
      generationId,
      credits: 1,
    });

    return { unlocked: true, alreadyUnlocked: false };
  });
}

/**
 * FIFO-walk the user's purchases and grants in chronological order to
 * determine which bucket the next credit will be drawn from. Throws if the
 * user has no remaining balance. Grants default to "three" tier — admins
 * granting credits don't pick a tier, so we land in the middle.
 */
async function resolvePackTierForNextCredit(tx: DbTransaction, userId: string): Promise<PackTier> {
  const [usageRow] = await tx
    .select({
      total: sql<number>`coalesce(sum(${schema.creditUsages.credits}), 0)`,
    })
    .from(schema.creditUsages)
    .where(eq(schema.creditUsages.userId, userId));
  const used = Number(usageRow?.total ?? 0);

  const [purchases, grants] = await Promise.all([
    tx
      .select({
        packId: schema.creditTransactions.packId,
        credits: schema.creditTransactions.credits,
        createdAt: schema.creditTransactions.createdAt,
      })
      .from(schema.creditTransactions)
      .where(
        sql`${schema.creditTransactions.userId} = ${userId} and ${schema.creditTransactions.status} = 'completed'`,
      ),
    tx
      .select({
        credits: schema.creditGrants.credits,
        createdAt: schema.creditGrants.createdAt,
      })
      .from(schema.creditGrants)
      .where(eq(schema.creditGrants.userId, userId)),
  ]);

  const buckets: { tier: PackTier; credits: number; createdAt: Date }[] = [
    ...purchases.map((p) => ({
      tier: packIdToTier(p.packId),
      credits: p.credits,
      createdAt: p.createdAt,
    })),
    ...grants.map((g) => ({
      tier: "three" as const,
      credits: g.credits,
      createdAt: g.createdAt,
    })),
  ].sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());

  const nextIndex = used + 1;
  let allocated = 0;
  for (const b of buckets) {
    allocated += b.credits;
    if (nextIndex <= allocated) return b.tier;
  }
  throw new Error("Buy a photo pack before starting a shoot.");
}

async function loadRosterAsSubjects(userId: string, subjectIds?: string[]): Promise<Subject[]> {
  const filter =
    subjectIds && subjectIds.length > 0
      ? and(eq(schema.people.userId, userId), inArray(schema.people.id, subjectIds))
      : eq(schema.people.userId, userId);
  const people = await db
    .select()
    .from(schema.people)
    .where(filter)
    .orderBy(asc(schema.people.createdAt));
  const personIds = people.map((person) => person.id);
  const photos =
    personIds.length > 0
      ? await db
          .select()
          .from(schema.photos)
          .where(inArray(schema.photos.personId, personIds))
          .orderBy(asc(schema.photos.createdAt))
      : [];
  const photoByPerson = new Map<string, (typeof photos)[number]>();

  for (const photo of photos) {
    photoByPerson.set(photo.personId, photo);
  }

  return people.map((person) => {
    const photo = photoByPerson.get(person.id);
    return {
      personId: person.id,
      name: person.name,
      role: person.role,
      notes: person.notes ?? null,
      referencePaths: photo ? [path.posix.join("uploads", person.id, photo.fileName)] : [],
    };
  });
}
