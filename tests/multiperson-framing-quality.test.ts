import assert from "node:assert/strict";
import test from "node:test";

import { OpenAIImageInput } from "../src/lib/openai/image-input";
import { generateOpenAIImage } from "../src/lib/openai/images";
import type { Subject } from "../src/lib/providers/types";
import { buildGenerationPrompt } from "../src/lib/prompts";
import { getReplicateClient } from "../src/lib/replicate/client";
import {
  buildGenerationPredictionPrompts,
  createGenerationPredictions,
  createSavedReferencePrediction,
  createSinglePrediction,
} from "../src/lib/replicate/generate";
import { GENERATION_MODEL_IDS, MODEL_CATALOG } from "../src/lib/replicate/models";
import { getTheme } from "../src/lib/themes";
import { buildReferenceOutputInputs } from "../src/lib/vibe-reference";

function makeSubjects(count: number): Subject[] {
  const roles: Subject["role"][] = ["adult", "adult", "child", "child", "pet"];
  return Array.from({ length: count }, (_, idx) => ({
    personId: `p-${idx + 1}`,
    name: `Person ${idx + 1}`,
    role: roles[idx % roles.length],
    notes: null,
    referencePaths: [`uploads/p-${idx + 1}/ref.jpg`],
  }));
}

test("1-2 subjects keep existing environmental framing and motion-blur pose behavior", () => {
  const twoSubjects = makeSubjects(2);
  const theme = getTheme("golden-hour-beach");
  const basePrompt = buildGenerationPrompt(theme, twoSubjects);

  const prompts = buildGenerationPredictionPrompts({
    basePrompt,
    aspectRatio: "2:3",
    variants: 4,
    subjects: twoSubjects,
    variationPrompts: [
      "wide environmental establishing frame in the dunes",
      "slot 4 composition with wide environmental framing",
      "walking candidly along the water edge",
      "close portrait with warm smiles",
    ],
  });

  assert.match(prompts[0], /40-55%/);
  assert.match(prompts[1], /35-50%/);
  assert.match(prompts[2], /restrained motion blur/i);
  for (const prompt of prompts) {
    assert.doesNotMatch(prompt, /Portrait 2:3 group arrangement:/i);
    assert.doesNotMatch(prompt, /unobstructed and turned front or three-quarter/i);
  }
});

test("3-person shoots drop 35-55% distant crops, enforce high/critical facePriority, and keep faces unobstructed", () => {
  const threeSubjects = makeSubjects(3);
  const theme = getTheme("golden-hour-beach");
  const basePrompt = buildGenerationPrompt(theme, threeSubjects);

  const prompts = buildGenerationPredictionPrompts({
    basePrompt,
    aspectRatio: "3:2",
    variants: 4,
    subjects: threeSubjects,
    variationPrompts: [
      "wide environmental establishing shot in a golden meadow",
      "slot 4 composition with wide environmental framing",
      "walking candidly along the beach path",
      "close portrait with warm smiles",
    ],
  });

  assert.match(prompts[0], /medium group portrait crop/i);
  assert.match(prompts[1], /medium-close group card crop/i);
  assert.match(prompts[2], /crisp sharp faces/i);

  for (const [index, prompt] of prompts.entries()) {
    assert.doesNotMatch(prompt, /35-50%|40-55%|35-55%/i, `3-person slot ${index + 1}`);
    assert.doesNotMatch(prompt, /moderate-wide/i, `3-person slot ${index + 1}`);
    assert.doesNotMatch(
      prompt,
      /keep faces coherent and readable while allowing more environment/i,
      `3-person slot ${index + 1} must upgrade medium facePriority`,
    );
    assert.match(
      prompt,
      /unobstructed and turned front or three-quarter toward the camera/i,
      `3-person slot ${index + 1}`,
    );
    assert.doesNotMatch(prompt, /restrained motion blur/i, `3-person slot ${index + 1}`);
    assert.doesNotMatch(
      prompt,
      /Portrait 2:3 group arrangement:/i,
      `3-person 3:2 slot ${index + 1}`,
    );
  }
});

test("4+ person shoots enforce critical facePriority and emit staggered two-row arrangement only on 2:3 portrait", () => {
  const fourSubjects = makeSubjects(4);
  const fiveSubjects = makeSubjects(5);
  const theme = getTheme("golden-hour-beach");

  const portraitPrompts = buildGenerationPredictionPrompts({
    basePrompt: buildGenerationPrompt(theme, fourSubjects),
    aspectRatio: "2:3",
    variants: 4,
    subjects: fourSubjects,
  });

  for (const [index, prompt] of portraitPrompts.entries()) {
    assert.doesNotMatch(prompt, /35-50%|40-55%|35-55%/i, `4-person 2:3 slot ${index + 1}`);
    assert.match(prompt, /Portrait 2:3 group arrangement:/i, `4-person 2:3 slot ${index + 1}`);
    assert.match(prompt, /two staggered rows/i, `4-person 2:3 slot ${index + 1}`);
    assert.match(
      prompt,
      /make faces the dominant readable detail with crisp expressions/i,
      `4-person 2:3 slot ${index + 1}`,
    );
  }

  const landscapePrompts = buildGenerationPredictionPrompts({
    basePrompt: buildGenerationPrompt(theme, fiveSubjects),
    aspectRatio: "3:2",
    variants: 4,
    subjects: fiveSubjects,
  });

  for (const [index, prompt] of landscapePrompts.entries()) {
    assert.doesNotMatch(prompt, /35-50%|40-55%|35-55%/i, `5-person 3:2 slot ${index + 1}`);
    assert.doesNotMatch(
      prompt,
      /Portrait 2:3 group arrangement:/i,
      `5-person 3:2 slot ${index + 1}`,
    );
    assert.match(
      prompt,
      /make faces the dominant readable detail with crisp expressions/i,
      `5-person 3:2 slot ${index + 1}`,
    );
  }
});

test("OpenAIImageInput version 1 accepts low/medium/high quality and generateOpenAIImage never sends input_fidelity", async (t) => {
  const previousKey = process.env.OPENAI_API_KEY;
  process.env.OPENAI_API_KEY = "test-openai-key";
  t.after(() => {
    if (previousKey === undefined) delete process.env.OPENAI_API_KEY;
    else process.env.OPENAI_API_KEY = previousKey;
  });

  for (const quality of ["low", "medium", "high"] as const) {
    const parsed = OpenAIImageInput.parse({
      version: 1,
      model: "gpt-image-2.5-sunburst",
      quality,
      size: "1536x1024",
      outputFormat: "png",
      moderation: "low",
      prompt: "Family portrait",
      imageKeys: ["uploads/p-1/ref.jpg"],
    });
    assert.equal(parsed.quality, quality);
  }

  assert.throws(() =>
    OpenAIImageInput.parse({
      version: 1,
      model: "gpt-image-2.5-flare",
      quality: "invalid-tier",
      size: "1536x1024",
      outputFormat: "png",
      moderation: "low",
      prompt: "Family portrait",
      imageKeys: ["uploads/p-1/ref.jpg"],
    }),
  );

  for (const model of ["gpt-image-2.5-sunburst", "gpt-image-2.5-flare"] as const) {
    for (const quality of ["high", "medium"] as const) {
      let seenQuality: FormDataEntryValue | null = null;
      let hasInputFidelity = true;
      await generateOpenAIImage(
        {
          version: 1,
          model,
          quality,
          size: "1536x1024",
          outputFormat: "png",
          moderation: "low",
          prompt: "Family portrait",
          imageKeys: ["uploads/p-1/ref.jpg"],
        },
        {
          readImage: async () => Buffer.from("jpeg-bytes"),
          fetch: async (_url, options) => {
            const form = options?.body as FormData;
            seenQuality = form.get("quality");
            hasInputFidelity = form.has("input_fidelity");
            return Response.json({
              data: [{ b64_json: Buffer.from("out").toString("base64") }],
            });
          },
        },
      );
      assert.equal(seenQuality, quality);
      assert.equal(hasInputFidelity, false);
    }
  }
});

test("all GENERATION_MODEL_IDS use global High quality / 2K / 2k defaults and never emit input_fidelity", async (t) => {
  const previousToken = process.env.REPLICATE_API_TOKEN;
  const previousCdn = process.env.CLOUDFLARE_PUBLIC_URL;
  process.env.REPLICATE_API_TOKEN = "test-token";
  process.env.CLOUDFLARE_PUBLIC_URL = "https://images.example.com";
  t.after(() => {
    if (previousToken === undefined) delete process.env.REPLICATE_API_TOKEN;
    else process.env.REPLICATE_API_TOKEN = previousToken;
    if (previousCdn === undefined) delete process.env.CLOUDFLARE_PUBLIC_URL;
    else process.env.CLOUDFLARE_PUBLIC_URL = previousCdn;
  });

  assert.equal(GENERATION_MODEL_IDS.length, 11);

  const client = await getReplicateClient();
  const requests: { model: string; input: Record<string, unknown> }[] = [];
  t.mock.method(
    client.predictions,
    "create",
    async (request: { model: string; input: Record<string, unknown> }) => {
      requests.push(request);
      return { id: `pred-${requests.length}` };
    },
  );

  const fourSubjects = makeSubjects(4);
  const beachTheme = getTheme("golden-hour-beach");
  const basePrompt = buildGenerationPrompt(beachTheme, fourSubjects);

  for (const modelId of GENERATION_MODEL_IDS) {
    const model = MODEL_CATALOG[modelId];
    const refInput = buildReferenceOutputInputs({
      themeIds: ["golden-hour-beach"],
      subjects: fourSubjects,
      aspectRatio: "2:3",
      modelId,
    })[0];

    if (modelId === "flux-3-image") {
      assert.equal(model.tierLabel, "2K resolution");
      assert.equal(refInput.providerSettings.resolution, "2k");
    } else if (
      modelId === "qwen-image-3.5" ||
      modelId === "nanobanana" ||
      modelId === "nano-banana-3" ||
      modelId === "nano-banana-pro"
    ) {
      assert.equal(model.tierLabel, "2K resolution");
      assert.equal(refInput.providerSettings.resolution, "2K");
    } else {
      assert.equal(model.tierLabel, "High quality");
      assert.equal(model.gptImageQuality, "high");
      assert.equal(refInput.providerSettings.quality, "high");
    }

    if (model.provider === "openai") {
      continue;
    }

    await createSavedReferencePrediction(refInput);
    const refReq = requests.at(-1)!;
    assert.equal("input_fidelity" in refReq.input, false, `${modelId} reference input_fidelity`);

    await createGenerationPredictions({
      prompt: basePrompt,
      aspectRatio: "2:3",
      subjects: fourSubjects,
      variants: 1,
      modelId,
    });
    const genReq = requests.at(-1)!;
    assert.equal(
      "input_fidelity" in genReq.input,
      false,
      `${modelId} current-prompt input_fidelity`,
    );
    assert.match(
      String(genReq.input.prompt),
      /Portrait 2:3 group arrangement:/i,
      `${modelId} 4-person 2:3 prompt`,
    );

    if (modelId === "flux-3-image") {
      assert.equal(refReq.input.resolution, "2k");
      assert.equal(genReq.input.resolution, "2k");
    } else if (
      modelId === "qwen-image-3.5" ||
      modelId === "nanobanana" ||
      modelId === "nano-banana-3" ||
      modelId === "nano-banana-pro"
    ) {
      assert.equal(refReq.input.resolution, "2K");
      assert.equal(genReq.input.resolution, "2K");
    } else {
      assert.equal(refReq.input.quality, "high");
      assert.equal(genReq.input.quality, "high");
    }
  }

  // Verify saved legacy 1K/1k providerSettings on retries are still honored.
  await createSinglePrediction({
    modelId: "flux-3-image",
    basePrompt: "Saved retry",
    variantIndex: 0,
    aspectRatio: "3:2",
    imageUrls: ["https://images.example.com/a.jpg"],
    exactPrompt: true,
    providerSettings: { resolution: "1k", outputFormat: "jpg" },
  });
  assert.equal(requests.at(-1)?.input.resolution, "1k");

  await createSinglePrediction({
    modelId: "nano-banana-3",
    basePrompt: "Saved retry",
    variantIndex: 0,
    aspectRatio: "3:2",
    imageUrls: ["https://images.example.com/a.jpg"],
    exactPrompt: true,
    providerSettings: { resolution: "1K", outputFormat: "jpg" },
  });
  assert.equal(requests.at(-1)?.input.resolution, "1K");
});
