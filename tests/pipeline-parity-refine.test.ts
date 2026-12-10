import assert from "node:assert/strict";
import test from "node:test";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { eq } from "drizzle-orm";
import sharp from "sharp";
import { schema } from "../src/lib/db";
import type { OpenAIImageInput } from "../src/lib/openai/image-input";
import { buildGenerationPrompt } from "../src/lib/prompts";
import type { Subject } from "../src/lib/providers/types";
import { parsePredictionSlots, runRegeneration } from "../src/lib/refine-queries";
import { getReplicateClient } from "../src/lib/replicate/client";
import { refineImage as replicateRefineImage } from "../src/lib/replicate/refine";
import { getTheme } from "../src/lib/themes";
import { buildReferenceOutputInputs, type ReferenceOutputInput } from "../src/lib/vibe-reference";

async function createTestDb() {
  const pg = new PGlite();
  await pg.exec(`
    create schema familyphotoai;
    create table familyphotoai.people (
      id text primary key,
      user_id text not null,
      name text not null,
      role text not null,
      notes text,
      created_at timestamp not null default now()
    );
    create table familyphotoai.photos (
      id text primary key,
      person_id text not null references familyphotoai.people(id) on delete cascade,
      file_name text not null,
      width integer not null,
      height integer not null,
      is_primary boolean not null default false,
      created_at timestamp not null default now()
    );
    create table familyphotoai.app_settings (
      id text primary key,
      default_model text not null default 'gpt-image-2',
      default_generation_method text not null default 'current-prompt',
      updated_at timestamp not null default now()
    );
    create table familyphotoai.generations (
      id text primary key,
      user_id text not null,
      theme_id text not null,
      prompt text not null,
      provider_id text not null,
      status text not null default 'pending',
      error_message text,
      subject_snapshot text not null,
      wardrobe_note text,
      card_text text,
      aspect_ratio text,
      location_reference_path text,
      custom_vibe_description text,
      replicate_prediction_ids text,
      model text not null default 'gpt-image-2',
      generation_method text not null default 'current-prompt',
      reference_inputs text,
      pack_tier text,
      free_preview boolean not null default false,
      created_at timestamp not null default now()
    );
    create table familyphotoai.images (
      id text primary key,
      generation_id text not null references familyphotoai.generations(id) on delete cascade,
      file_name text not null,
      width integer not null,
      height integer not null,
      aspect_ratio text not null,
      is_favorite boolean not null default false,
      rating text,
      rated_at timestamp,
      theme_id text,
      art_style_id text,
      parent_image_id text,
      root_image_id text,
      refine_instruction text,
      replicate_prediction_id text unique,
      created_at timestamp not null default now()
    );
    create table familyphotoai.image_jobs (
      id text primary key,
      generation_id text not null references familyphotoai.generations(id) on delete cascade,
      slot_index integer not null,
      input text not null,
      theme_id text not null,
      art_style_id text,
      status text not null default 'queued',
      started_at timestamp,
      request_id text,
      usage text,
      error text,
      created_at timestamp not null default now()
    );
    create table familyphotoai.credit_transactions (
      id text primary key,
      user_id text not null,
      stripe_session_id text not null,
      pack_id text not null,
      credits integer not null,
      amount_cents integer not null,
      currency text not null default 'usd',
      status text not null default 'completed',
      created_at timestamp not null default now()
    );
    create table familyphotoai.credit_grants (
      id text primary key,
      user_id text not null,
      credits integer not null,
      reason text not null,
      created_at timestamp not null default now()
    );
    create table familyphotoai.credit_usages (
      id text primary key,
      user_id text not null,
      generation_id text not null references familyphotoai.generations(id) on delete cascade,
      credits integer not null default 1,
      created_at timestamp not null default now()
    );
    create table familyphotoai.gift_codes (
      id text primary key,
      code text not null,
      pack_id text not null,
      credits integer not null,
      buyer_user_id text not null,
      redeemed_by_user_id text,
      stripe_session_id text not null,
      created_at timestamp not null default now(),
      redeemed_at timestamp
    );
    create table familyphotoai.subscriptions (
      id text primary key,
      user_id text not null,
      stripe_subscription_id text not null,
      stripe_customer_id text not null,
      status text not null,
      current_period_end timestamp not null,
      cancel_at_period_end boolean not null default false,
      created_at timestamp not null default now(),
      updated_at timestamp not null default now()
    );
  `);
  const testDb = drizzle(pg, { schema });
  return { pg, testDb };
}

function withTestEnv(
  t: test.TestContext,
  overrides: Record<string, string | undefined>,
): () => void {
  const previous = new Map<string, string | undefined>();
  for (const [key, value] of Object.entries(overrides)) {
    previous.set(key, process.env[key]);
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  const restore = () => {
    for (const [key, value] of previous.entries()) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  };
  t.after(restore);
  return restore;
}

async function seedRoster(pg: PGlite, userId: string) {
  await pg.exec(`
    insert into familyphotoai.credit_grants (id, user_id, credits, reason) values
      ('grant-${userId}', '${userId}', 10, 'test');
    insert into familyphotoai.people (id, user_id, name, role, notes, created_at) values
      ('p1', '${userId}', 'Elena', 'adult', 'brown hair', '2026-01-01 00:00:01'),
      ('p2', '${userId}', 'Marco', 'adult', 'glasses', '2026-01-01 00:00:02'),
      ('p3', '${userId}', 'Leo', 'child', '5 years old', '2026-01-01 00:00:03'),
      ('p4', '${userId}', 'Sofia', 'child', '8 years old', '2026-01-01 00:00:04'),
      ('pet1', '${userId}', 'Luna', 'pet', 'golden retriever', '2026-01-01 00:00:05');
    insert into familyphotoai.photos (id, person_id, file_name, width, height) values
      ('ph1', 'p1', 'elena.jpg', 1024, 1024),
      ('ph2', 'p2', 'marco.jpg', 1024, 1024),
      ('ph3', 'p3', 'leo.jpg', 1024, 1024),
      ('ph4', 'p4', 'sofia.jpg', 1024, 1024),
      ('ph5', 'pet1', 'luna.jpg', 1024, 1024);
  `);
}

test("PIPE-05: Theme.supportsPets=false rejects pet rosters before credit deduction", async (t) => {
  withTestEnv(t, {
    BETTER_AUTH_URL: "http://localhost:3010",
    BETTER_AUTH_SECRET: "pipeline-parity-test-secret-with-at-least-32-chars",
    REPLICATE_API_TOKEN: "test-token",
    CLOUDFLARE_PUBLIC_URL: "https://cdn.example.com",
    MOCK_MODE: undefined,
    NEXT_PUBLIC_MOCK_MODE: undefined,
  });

  const { pg, testDb } = await createTestDb();
  const previousDb = globalThis.__db;
  globalThis.__db = testDb as unknown as NonNullable<typeof globalThis.__db>;
  t.after(async () => {
    globalThis.__db = previousDb;
    await pg.close();
  });

  const userId = "user-pets-guard";
  await seedRoster(pg, userId);

  const { startGeneration } = await import("../src/lib/generate-queries");

  for (const themeId of ["stacked-love", "film-noir"]) {
    await assert.rejects(
      startGeneration(
        {
          themeId,
          outputType: "photoshoot",
          subjectIds: ["p1", "pet1"],
        },
        { userId },
        { resolveAdmin: async () => false },
      ),
      /doesn't support pets/i,
    );
  }

  const generations = await testDb.select().from(schema.generations);
  const usages = await testDb.select().from(schema.creditUsages);
  assert.equal(generations.length, 0);
  assert.equal(usages.length, 0);
});

test("PIPE-02: 4+ photoshoots bias 2:3 themes to 3:2, explicit 2:3 override stays 2:3 with staggered two-row guidance, 3-person stays 2:3", async (t) => {
  withTestEnv(t, {
    BETTER_AUTH_URL: "http://localhost:3010",
    BETTER_AUTH_SECRET: "pipeline-parity-test-secret-with-at-least-32-chars",
    REPLICATE_API_TOKEN: "test-token",
    CLOUDFLARE_PUBLIC_URL: "https://cdn.example.com",
    MOCK_MODE: undefined,
    NEXT_PUBLIC_MOCK_MODE: undefined,
  });

  const { pg, testDb } = await createTestDb();
  const previousDb = globalThis.__db;
  globalThis.__db = testDb as unknown as NonNullable<typeof globalThis.__db>;
  t.after(async () => {
    globalThis.__db = previousDb;
    await pg.close();
  });

  const userId = "user-aspect-bias";
  await seedRoster(pg, userId);

  const client = await getReplicateClient();
  const capturedInputs: Array<Record<string, unknown>> = [];
  let seq = 0;
  t.mock.method(
    client.predictions,
    "create",
    async (payload: { model: string; input: Record<string, unknown> }) => {
      capturedInputs.push(payload.input);
      return { id: `pred-aspect-${++seq}` };
    },
  );

  const { previewGenerationPrompts, startGeneration } = await import("../src/lib/generate-queries");
  const copyNoop = async () => {};

  // 1. 4 adults on stacked-love (2:3 default) without aspectOverride -> biases to 3:2
  const previewBiased = await previewGenerationPrompts(
    {
      themeId: "stacked-love",
      outputType: "photoshoot",
      subjectIds: ["p1", "p2", "p3", "p4"],
    },
    { userId },
    { resolveAdmin: async () => true },
  );
  assert.equal(previewBiased.prompts.length, 4);
  for (const prompt of previewBiased.prompts) {
    assert.doesNotMatch(prompt, /Portrait 2:3 group arrangement:/);
  }

  const biasedLaunch = await startGeneration(
    {
      themeId: "stacked-love",
      outputType: "photoshoot",
      subjectIds: ["p1", "p2", "p3", "p4"],
    },
    { userId },
    { resolveAdmin: async () => false, copyImage: copyNoop },
  );
  const [biasedGen] = await testDb
    .select()
    .from(schema.generations)
    .where(eq(schema.generations.id, biasedLaunch.generationId));
  assert.equal(biasedGen.aspectRatio, "3:2");
  assert.equal(capturedInputs[0].aspect_ratio, "3:2");

  // 2. Same 4 adults with explicit aspectOverride: "2:3" -> stays 2:3 AND includes staggered two-row portrait composition
  const previewExplicit = await previewGenerationPrompts(
    {
      themeId: "stacked-love",
      outputType: "photoshoot",
      subjectIds: ["p1", "p2", "p3", "p4"],
      aspectOverride: "2:3",
    },
    { userId },
    { resolveAdmin: async () => true },
  );
  assert.equal(previewExplicit.prompts.length, 4);
  for (const prompt of previewExplicit.prompts) {
    assert.match(prompt, /Portrait 2:3 group arrangement:/);
  }

  const explicitLaunch = await startGeneration(
    {
      themeId: "stacked-love",
      outputType: "photoshoot",
      subjectIds: ["p1", "p2", "p3", "p4"],
      aspectOverride: "2:3",
    },
    { userId },
    { resolveAdmin: async () => false, copyImage: copyNoop },
  );
  const [explicitGen] = await testDb
    .select()
    .from(schema.generations)
    .where(eq(schema.generations.id, explicitLaunch.generationId));
  assert.equal(explicitGen.aspectRatio, "2:3");
  assert.equal(capturedInputs[4].aspect_ratio, "2:3");
  assert.match(String(capturedInputs[4].prompt), /Portrait 2:3 group arrangement:/);

  // 3. 3 adults on stacked-love without aspectOverride -> remains 2:3
  const threeLaunch = await startGeneration(
    {
      themeId: "stacked-love",
      outputType: "photoshoot",
      subjectIds: ["p1", "p2", "p3"],
    },
    { userId },
    { resolveAdmin: async () => false, copyImage: copyNoop },
  );
  const [threeGen] = await testDb
    .select()
    .from(schema.generations)
    .where(eq(schema.generations.id, threeLaunch.generationId));
  assert.equal(threeGen.aspectRatio, "2:3");
  assert.equal(capturedInputs[8].aspect_ratio, "2:3");
});

test("PIPE-04: nano-banana-3 allows up to 14 reference images while gpt-image-2 caps at 10", async () => {
  const { maxReferenceImagesForModel } = await import("../src/lib/generate-queries");

  assert.equal(maxReferenceImagesForModel("nano-banana-3"), 14);
  assert.equal(maxReferenceImagesForModel("nanobanana"), 14);
  assert.equal(maxReferenceImagesForModel("nano-banana-pro"), 14);
  assert.equal(maxReferenceImagesForModel("gpt-image-2"), 10);
  assert.equal(maxReferenceImagesForModel("flux-3-image"), 10);

  const tenSubjects: Subject[] = Array.from({ length: 10 }, (_, idx) => ({
    personId: `s-${idx + 1}`,
    name: `Member ${idx + 1}`,
    role: "adult",
    referencePaths: [`uploads/s-${idx + 1}/ref.jpg`],
  }));

  const nb3Inputs = buildReferenceOutputInputs({
    themeIds: ["golden-hour-beach"],
    subjects: tenSubjects,
    aspectRatio: "3:2",
    modelId: "nano-banana-3",
  });
  // 1 demo + 10 subjects = 11 images
  assert.equal(nb3Inputs[0].imageKeys.length, 11);
  assert.ok(
    nb3Inputs.every(
      (entry) => entry.imageKeys.length <= maxReferenceImagesForModel("nano-banana-3"),
    ),
  );

  const gpt2Inputs = buildReferenceOutputInputs({
    themeIds: ["golden-hour-beach"],
    subjects: tenSubjects,
    aspectRatio: "3:2",
    modelId: "gpt-image-2",
  });
  assert.equal(gpt2Inputs[0].imageKeys.length, 11);
  assert.ok(
    gpt2Inputs.some((entry) => entry.imageKeys.length > maxReferenceImagesForModel("gpt-image-2")),
  );
});

test("PIPE-05: Unified subject ordering and Replicate current-prompt reference snapshotting", async (t) => {
  withTestEnv(t, {
    BETTER_AUTH_URL: "http://localhost:3010",
    BETTER_AUTH_SECRET: "pipeline-parity-test-secret-with-at-least-32-chars",
    REPLICATE_API_TOKEN: "test-token",
    CLOUDFLARE_PUBLIC_URL: "https://cdn.example.com",
    MOCK_MODE: undefined,
    NEXT_PUBLIC_MOCK_MODE: undefined,
  });

  const { pg, testDb } = await createTestDb();
  const previousDb = globalThis.__db;
  globalThis.__db = testDb as unknown as NonNullable<typeof globalThis.__db>;
  t.after(async () => {
    globalThis.__db = previousDb;
    await pg.close();
  });

  const userId = "user-order-snapshot";
  await seedRoster(pg, userId);

  const client = await getReplicateClient();
  const capturedCalls: Array<{ model: string; input: Record<string, unknown> }> = [];
  let predSeq = 0;
  t.mock.method(
    client.predictions,
    "create",
    async (payload: { model: string; input: Record<string, unknown> }) => {
      capturedCalls.push(payload);
      return { id: `pred-order-${++predSeq}` };
    },
  );

  const copied: Array<{ from: string; to: string }> = [];
  const { startGeneration } = await import("../src/lib/generate-queries");

  const result = await startGeneration(
    {
      themeId: "golden-hour-beach",
      outputType: "photoshoot",
      subjectIds: ["p3", "p1", "p2"],
      locationReferencePath: `locations/${userId}/dunes12345.jpg`,
    },
    { userId },
    {
      resolveAdmin: async () => false,
      copyImage: async (from, to) => {
        copied.push({ from, to });
      },
    },
  );

  const [gen] = await testDb
    .select()
    .from(schema.generations)
    .where(eq(schema.generations.id, result.generationId));
  assert.ok(gen);

  // Prompt reference identity map follows [p3, p1, p2] = [Leo, Elena, Marco]
  assert.match(
    gen.prompt,
    /Reference identity map: reference image 1 is Leo \(child, 5 years old\), reference image 2 is Elena \(adult, brown hair\), reference image 3 is Marco \(adult, glasses\)\./,
  );

  // Persisted subjectSnapshot preserves [p3, p1, p2] order AND snapshotted reference paths
  const snapshot = JSON.parse(gen.subjectSnapshot) as Subject[];
  assert.deepEqual(
    snapshot.map((s) => s.personId),
    ["p3", "p1", "p2"],
  );
  assert.deepEqual(
    snapshot.map((s) => s.referencePaths[0]),
    [
      `generations/${gen.id}/references/subject-1-1.jpg`,
      `generations/${gen.id}/references/subject-2-1.jpg`,
      `generations/${gen.id}/references/subject-3-1.jpg`,
    ],
  );
  assert.equal(gen.locationReferencePath, `generations/${gen.id}/references/location.jpg`);

  // copyImage copied all 3 subject selfies + location reference
  assert.deepEqual(copied, [
    { from: "uploads/p3/leo.jpg", to: `generations/${gen.id}/references/subject-1-1.jpg` },
    { from: "uploads/p1/elena.jpg", to: `generations/${gen.id}/references/subject-2-1.jpg` },
    { from: "uploads/p2/marco.jpg", to: `generations/${gen.id}/references/subject-3-1.jpg` },
    {
      from: `locations/${userId}/dunes12345.jpg`,
      to: `generations/${gen.id}/references/location.jpg`,
    },
  ]);

  // Replicate predictions receive snapshotted CDN URLs
  assert.equal(capturedCalls.length, 4);
  for (const call of capturedCalls) {
    assert.deepEqual(call.input.input_images, [
      `https://cdn.example.com/generations/${gen.id}/references/subject-1-1.jpg`,
      `https://cdn.example.com/generations/${gen.id}/references/subject-2-1.jpg`,
      `https://cdn.example.com/generations/${gen.id}/references/subject-3-1.jpg`,
      `https://cdn.example.com/generations/${gen.id}/references/location.jpg`,
    ]);
  }
});

test("PIPE-03: Direct OpenAI shoots enqueue quality high, expected size, ordered imageKeys, and zero input_fidelity", async (t) => {
  withTestEnv(t, {
    BETTER_AUTH_URL: "http://localhost:3010",
    BETTER_AUTH_SECRET: "pipeline-parity-test-secret-with-at-least-32-chars",
    OPENAI_API_KEY: "sk-test-openai-key",
    CLOUDFLARE_PUBLIC_URL: "https://cdn.example.com",
    MOCK_MODE: undefined,
    NEXT_PUBLIC_MOCK_MODE: undefined,
  });

  const { pg, testDb } = await createTestDb();
  const previousDb = globalThis.__db;
  globalThis.__db = testDb as unknown as NonNullable<typeof globalThis.__db>;
  t.after(async () => {
    globalThis.__db = previousDb;
    await pg.close();
  });

  const userId = "user-openai-high";
  await seedRoster(pg, userId);

  const { startGeneration } = await import("../src/lib/generate-queries");

  for (const modelId of ["openai-sunburst-medium", "openai-flare-medium"] as const) {
    let capturedGenerationId = "";
    let capturedInputs: Array<{
      input: OpenAIImageInput;
      themeId: string;
      artStyleId?: string | null;
    }> = [];
    const scheduled: string[] = [];

    const result = await startGeneration(
      {
        themeId: "golden-hour-beach",
        outputType: "photoshoot",
        subjectIds: ["p3", "p1", "p2"],
        modelId,
      },
      { userId },
      {
        resolveAdmin: async () => true,
        enqueueOpenAIJobs: async (generationId, inputs) => {
          capturedGenerationId = generationId;
          capturedInputs = inputs;
        },
        scheduleOpenAIJobs: (generationId) => {
          scheduled.push(generationId);
        },
      },
    );

    assert.equal(capturedGenerationId, result.generationId);
    assert.deepEqual(scheduled, [result.generationId]);
    assert.equal(capturedInputs.length, 4);
    for (const entry of capturedInputs) {
      assert.equal(entry.input.version, 1);
      assert.equal(entry.input.quality, "high");
      assert.equal(entry.input.size, "1536x1024");
      assert.deepEqual(entry.input.imageKeys, [
        "uploads/p3/leo.jpg",
        "uploads/p1/elena.jpg",
        "uploads/p2/marco.jpg",
      ]);
      assert.equal("input_fidelity" in entry.input, false);
    }
  }
});

test("PIPE-06: parsePredictionSlots preserves full PredictionSlot fields and sorts by slotIndex", () => {
  const raw = JSON.stringify([
    {
      id: "pred-2",
      retries: 1,
      slotIndex: 2,
      basePrompt: "Slot 2 base prompt",
      exactPrompt: true,
      variationPrompt: "Slot 2 variation",
      themeId: "film-noir",
      artStyleId: "watercolor",
      referenceInputIndex: 2,
    },
    {
      id: "pred-0",
      retries: 0,
      slotIndex: 0,
      basePrompt: "Slot 0 base prompt",
      variationPrompt: "Slot 0 variation",
      themeId: "golden-hour-beach",
      referenceInputIndex: 0,
    },
  ]);

  const slots = parsePredictionSlots(raw);
  assert.deepEqual(slots, [
    {
      id: "pred-0",
      retries: 0,
      slotIndex: 0,
      basePrompt: "Slot 0 base prompt",
      variationPrompt: "Slot 0 variation",
      themeId: "golden-hour-beach",
      referenceInputIndex: 0,
    },
    {
      id: "pred-2",
      retries: 1,
      slotIndex: 2,
      basePrompt: "Slot 2 base prompt",
      exactPrompt: true,
      variationPrompt: "Slot 2 variation",
      themeId: "film-noir",
      artStyleId: "watercolor",
      referenceInputIndex: 2,
    },
  ]);
});

test("PIPE-06: Replicate current-prompt and vibe-reference refinements preserve slot.basePrompt, referenceInputs, subjects, and framing", async (t) => {
  withTestEnv(t, {
    REPLICATE_API_TOKEN: "test-token",
    CLOUDFLARE_PUBLIC_URL: "https://cdn.example.com",
    MOCK_MODE: undefined,
    NEXT_PUBLIC_MOCK_MODE: undefined,
  });

  const pngBytes = await sharp({
    create: { width: 4, height: 4, channels: 3, background: { r: 120, g: 140, b: 160 } },
  })
    .png()
    .toBuffer();

  const client = await getReplicateClient();
  const createdPayloads: Array<{ model: string; input: Record<string, unknown> }> = [];
  let predSeq = 0;

  t.mock.method(
    client.predictions,
    "create",
    async (payload: { model: string; input: Record<string, unknown> }) => {
      createdPayloads.push(payload);
      return { id: `refine-pred-${++predSeq}` };
    },
  );
  t.mock.method(client.predictions, "get", async (id: string) => ({
    id,
    status: "succeeded",
    output: "https://replicate.delivery/mock-refined.png",
  }));
  t.mock.method(globalThis, "fetch", async () => {
    return new Response(new Uint8Array(pngBytes), {
      status: 200,
      headers: { "content-type": "image/png" },
    });
  });

  // 1. Replicate current-prompt multi-vibe refinement with slot.basePrompt and 3+ snapshotted subjects
  const subjects: Subject[] = [
    {
      personId: "p1",
      name: "Elena",
      role: "adult",
      referencePaths: ["generations/gen-1/references/subject-1-1.jpg"],
    },
    {
      personId: "p2",
      name: "Marco",
      role: "adult",
      referencePaths: ["generations/gen-1/references/subject-2-1.jpg"],
    },
    {
      personId: "p3",
      name: "Leo",
      role: "child",
      referencePaths: ["generations/gen-1/references/subject-3-1.jpg"],
    },
    {
      personId: "p4",
      name: "Sofia",
      role: "child",
      referencePaths: ["generations/gen-1/references/subject-4-1.jpg"],
    },
  ];
  const slotThemePrompt = buildGenerationPrompt(getTheme("film-noir"), subjects);
  const rootThemePrompt = buildGenerationPrompt(getTheme("golden-hour-beach"), subjects);

  const currentPromptResult = await runRegeneration({
    generation: {
      id: "gen-1",
      providerId: "gpt-image-2",
      model: "gpt-image-2",
      generationMethod: "current-prompt",
      themeId: "golden-hour-beach",
      prompt: rootThemePrompt,
      locationReferencePath: "generations/gen-1/references/location.jpg",
      referenceInputs: null,
    } as Parameters<typeof runRegeneration>[0]["generation"],
    subjects,
    aspectRatio: "2:3",
    instruction: "Warmer afternoon light",
    history: [],
    originalSlot: {
      id: "orig-slot-1",
      retries: 0,
      slotIndex: 1,
      basePrompt: slotThemePrompt,
      variationPrompt: "Environmental wide shot in the studio.",
      themeId: "film-noir",
    },
    variantIndex: 1,
    rootImageId: "root-img-1",
  });

  assert.equal(currentPromptResult.predictionId, "refine-pred-1");
  assert.equal(createdPayloads.length, 1);
  const cpInput = createdPayloads[0].input;
  assert.deepEqual(cpInput.input_images, [
    "https://cdn.example.com/generations/gen-1/references/subject-1-1.jpg",
    "https://cdn.example.com/generations/gen-1/references/subject-2-1.jpg",
    "https://cdn.example.com/generations/gen-1/references/subject-3-1.jpg",
    "https://cdn.example.com/generations/gen-1/references/subject-4-1.jpg",
    "https://cdn.example.com/generations/gen-1/references/location.jpg",
  ]);
  const cpPrompt = String(cpInput.prompt);
  // Uses slot.basePrompt (film-noir), not generation.prompt (golden-hour-beach)
  assert.match(cpPrompt, /monochrome|noir|black-and-white|chiaroscuro/i);
  assert.doesNotMatch(cpPrompt, /ocean waves|sandy beach|golden-hour beach/i);
  // 4 subjects at 2:3 receives staggered two-row face-first framing
  assert.match(cpPrompt, /Portrait 2:3 group arrangement:/);
  assert.match(cpPrompt, /Warmer afternoon light/);

  // 2. Replicate vibe-reference refinement preserves saved referenceInputs
  const savedRefInputs: ReferenceOutputInput[] = [
    {
      version: 1,
      outputIndex: 0,
      themeId: "golden-hour-beach",
      demoAssetId: "demo-beach",
      demoVersion: "v1",
      modelId: "nano-banana-3",
      modelSlug: "google/nano-banana-2",
      providerSettings: {
        resolution: "2K",
        outputFormat: "jpg",
      },
      prompt: "Recreate the portrait in image 1 using only the 2 people in images 2–3.",
      imageKeys: [
        "demos/golden-hour-beach/v1.jpg",
        "generations/gen-ref/references/subject-1.jpg",
        "generations/gen-ref/references/subject-2.jpg",
      ],
      aspectRatio: "3:2",
    },
  ];

  const refResult = await runRegeneration({
    generation: {
      id: "gen-ref",
      providerId: "nano-banana-3",
      model: "nano-banana-3",
      generationMethod: "vibe-reference",
      themeId: "golden-hour-beach",
      prompt: "fallback prompt that should not be used",
      locationReferencePath: null,
      referenceInputs: JSON.stringify(savedRefInputs),
    } as Parameters<typeof runRegeneration>[0]["generation"],
    subjects: subjects.slice(0, 2),
    aspectRatio: "3:2",
    instruction: "Softer sunset glow",
    history: [],
    originalSlot: {
      id: "orig-ref-0",
      retries: 0,
      slotIndex: 0,
      referenceInputIndex: 0,
      themeId: "golden-hour-beach",
    },
    variantIndex: 0,
    rootImageId: "root-ref-0",
  });

  assert.equal(refResult.predictionId, "refine-pred-2");
  assert.equal(createdPayloads.length, 2);
  assert.equal(createdPayloads[1].model, "google/nano-banana-2");
  const refInput = createdPayloads[1].input;
  assert.equal(refInput.resolution, "2K");
  assert.equal(refInput.output_format, "jpg");
  assert.deepEqual(refInput.image_input, [
    "https://cdn.example.com/demos/golden-hour-beach/v1.jpg",
    "https://cdn.example.com/generations/gen-ref/references/subject-1.jpg",
    "https://cdn.example.com/generations/gen-ref/references/subject-2.jpg",
  ]);
  const refPrompt = String(refInput.prompt);
  assert.match(refPrompt, /Recreate the portrait in image 1/);
  assert.match(refPrompt, /Softer sunset glow/);
  assert.doesNotMatch(refPrompt, /Variant composition mode:/);
});

test("PIPE-06: replicate/refine.ts refineImage includes subject reference URLs, quality high, and image 1..N identity mapping", async (t) => {
  withTestEnv(t, {
    REPLICATE_API_TOKEN: "test-token",
    CLOUDFLARE_PUBLIC_URL: "https://cdn.example.com",
  });

  const jpegBytes = await sharp({
    create: { width: 4, height: 4, channels: 3, background: { r: 100, g: 120, b: 140 } },
  })
    .jpeg()
    .toBuffer();

  const client = await getReplicateClient();
  let capturedRunArgs: { model: string; options: { input: Record<string, unknown> } } | null = null;
  t.mock.method(
    client,
    "run",
    async (model: string, options: { input: Record<string, unknown> }) => {
      capturedRunArgs = { model, options };
      return "https://replicate.delivery/mock-sync-refine.jpg";
    },
  );
  t.mock.method(globalThis, "fetch", async () => {
    return new Response(new Uint8Array(jpegBytes), {
      status: 200,
      headers: { "content-type": "image/jpeg" },
    });
  });

  const subjects: Subject[] = [
    {
      personId: "p1",
      name: "Elena",
      role: "adult",
      referencePaths: ["generations/g1/references/subject-1-1.jpg"],
    },
    {
      personId: "p2",
      name: "Marco",
      role: "adult",
      referencePaths: ["generations/g1/references/subject-2-1.jpg"],
    },
  ];

  const result = await replicateRefineImage({
    baseImage: { imageId: "img-1", relativePath: "generations/g1/out-1.jpg" },
    history: [{ instruction: "Brighter sky", imageId: "img-0", imageRelativePath: "g1/0.jpg" }],
    instruction: "Fix Marco's smile slightly",
    themeBlurb: "Golden hour beach family portrait",
    aspectRatio: "3:2",
    subjects,
  });

  assert.equal(result.images.length, 1);
  assert.ok(capturedRunArgs);
  const input = (capturedRunArgs as { options: { input: Record<string, unknown> } }).options.input;
  assert.equal(input.quality, "high");
  assert.deepEqual(input.input_images, [
    "https://cdn.example.com/generations/g1/out-1.jpg",
    "https://cdn.example.com/generations/g1/references/subject-1-1.jpg",
    "https://cdn.example.com/generations/g1/references/subject-2-1.jpg",
  ]);
  const prompt = String(input.prompt);
  assert.match(prompt, /Image 1 is the current family portrait to refine\./);
  assert.match(prompt, /Images 2-3 are the original subject reference photos/);
  assert.match(prompt, /Fix Marco's smile slightly/);
});
