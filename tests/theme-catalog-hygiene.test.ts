import assert from "node:assert/strict";
import test from "node:test";
import { buildGenerationPrompt, consolidateSafetyLine } from "../src/lib/prompts";
import { THEME_VARIATION_PROMPTS } from "../src/lib/theme-variations";
import { THEMES, getTheme } from "../src/lib/themes";

const SAMPLE_SUBJECTS = [
  {
    personId: "p1",
    name: "Elena",
    role: "adult" as const,
    notes: null,
    referencePaths: ["uploads/p1/a.jpg"],
  },
  {
    personId: "p2",
    name: "Mateo",
    role: "adult" as const,
    notes: null,
    referencePaths: ["uploads/p2/a.jpg"],
  },
];

const BANNED_FACE_DEGRADING_PATTERNS: ReadonlyArray<{ label: string; pattern: RegExp }> = [
  { label: "motion blur", pattern: /\bmotion blur\b/i },
  { label: "blurred by motion", pattern: /\bblurred by motion\b/i },
  { label: "soft focus", pattern: /\bsoft focus\b/i },
  { label: "out of focus", pattern: /\bout of focus\b/i },
  { label: "hotspot on faces", pattern: /\bhotspot on (?:the nearest )?faces?\b/i },
  { label: "hot center hotspot", pattern: /\bhot center hotspot\b/i },
  { label: "slatted shadow across faces", pattern: /\bslatted shadow.*faces?\b/i },
  {
    label: "venetian shadows cutting across faces",
    pattern: /\bvenetian shadows cutting across faces\b/i,
  },
  { label: "red-eye", pattern: /\bred-eye\b/i },
  { label: "sunglasses", pattern: /\bsunglasses\b/i },
  { label: "turned away", pattern: /\bturned away\b/i },
  { label: "cropped by/candidly", pattern: /\bcropped (?:by|candidly)\b/i },
  { label: "magazine retouch", pattern: /\bmagazine retouch\b/i },
  { label: "cheeks and shoulders overlapping", pattern: /\bcheeks and shoulders overlapping\b/i },
  { label: "crushed blacks", pattern: /\bcrushed blacks\b/i },
  { label: "no fill", pattern: /\bno fill\b/i },
  { label: "glancing back", pattern: /\bglancing back\b/i },
  { label: "silhouetted against", pattern: /\bsilhouetted against\b/i },
  { label: "shaping silhouettes", pattern: /\bshaping silhouettes\b/i },
  { label: "hard backlight, elegant profiles", pattern: /\bhard backlight,\s*elegant profiles\b/i },
  { label: "fedora-inspired hat", pattern: /\bfedora-inspired hat\b/i },
];

const BANNED_ROSTER_LEAK_PATTERNS: ReadonlyArray<{ label: string; pattern: RegExp }> = [
  { label: "one kid", pattern: /\bone kid\b/i },
  { label: "two kids", pattern: /\btwo kids\b/i },
  { label: "a retriever", pattern: /\ba retriever\b/i },
  { label: "grandmother's attic", pattern: /grandmother's attic/i },
  { label: "the couple", pattern: /\bthe couple\b/i },
  { label: "one adult", pattern: /\bone adult\b/i },
  { label: "second adult", pattern: /\bsecond adult\b/i },
  { label: "parent-child", pattern: /\bparent-child\b/i },
  { label: "one child waving", pattern: /\bone child waving\b/i },
  {
    label: "father tossing baseball with children",
    pattern: /\bfather tossing baseball with children\b/i,
  },
  { label: "kids in coordinated", pattern: /\bkids in coordinated\b/i },
  { label: "the kids", pattern: /\bthe kids\b/i },
];

test("CAT-01: all 144 themes and their spec fields are free of face-degrading directives", () => {
  assert.equal(THEMES.length, 144);

  for (const theme of THEMES) {
    const specFields: ReadonlyArray<[string, string]> = [
      ["effectiveScene", theme.spec.scene ?? theme.blurb],
      ["style", theme.spec.style],
      ["camera", theme.spec.camera],
      ["lighting", theme.spec.lighting],
      ["composition", theme.spec.composition ?? ""],
      ["safety", theme.spec.safety ?? ""],
    ];

    for (const [fieldName, text] of specFields) {
      for (const { label, pattern } of BANNED_FACE_DEGRADING_PATTERNS) {
        assert.doesNotMatch(
          text,
          pattern,
          `theme "${theme.id}" spec.${fieldName} must not contain "${label}"`,
        );
      }
    }

    const prompt = buildGenerationPrompt(theme, SAMPLE_SUBJECTS, null, null);
    for (const { label, pattern } of BANNED_FACE_DEGRADING_PATTERNS) {
      assert.doesNotMatch(
        prompt,
        pattern,
        `theme "${theme.id}" generated prompt must not contain "${label}"`,
      );
    }
  }
});

test("CAT-01 & CAT-02: all 576 variation prompts across 144 themes are face-safe, cast-agnostic, and well-formed", () => {
  const variationEntries = Object.entries(THEME_VARIATION_PROMPTS);
  assert.equal(variationEntries.length, 144);

  let totalVariations = 0;

  for (const [themeId, variations] of variationEntries) {
    assert.ok(variations, `theme "${themeId}" must have variations`);
    assert.equal(variations.length, 4, `theme "${themeId}" must have exactly 4 variations`);

    variations.forEach((variation, index) => {
      totalVariations += 1;
      assert.match(
        variation,
        /^[^:]+:\s+.+/,
        `theme "${themeId}" variation[${index}] must keep "Label: description" format`,
      );

      for (const { label, pattern } of BANNED_FACE_DEGRADING_PATTERNS) {
        assert.doesNotMatch(
          variation,
          pattern,
          `theme "${themeId}" variation[${index}] must not contain "${label}"`,
        );
      }

      for (const { label, pattern } of BANNED_ROSTER_LEAK_PATTERNS) {
        assert.doesNotMatch(
          variation,
          pattern,
          `theme "${themeId}" variation[${index}] must not leak roster phrase "${label}"`,
        );
      }
    });
  }

  assert.equal(totalVariations, 576);
});

test("CAT-02: all 144 themes are free of roster and demographic leaks in effective scene and spec fields", () => {
  for (const theme of THEMES) {
    const checkedFields: ReadonlyArray<[string, string]> = [
      ["effectiveScene", theme.spec.scene ?? theme.blurb],
      ["lighting", theme.spec.lighting],
      ["style", theme.spec.style],
      ["composition", theme.spec.composition ?? ""],
    ];

    for (const [fieldName, text] of checkedFields) {
      for (const { label, pattern } of BANNED_ROSTER_LEAK_PATTERNS) {
        assert.doesNotMatch(
          text,
          pattern,
          `theme "${theme.id}" ${fieldName} must not leak roster phrase "${label}"`,
        );
      }
    }

    const prompt = buildGenerationPrompt(theme, SAMPLE_SUBJECTS, null, null);
    for (const { label, pattern } of BANNED_ROSTER_LEAK_PATTERNS) {
      assert.doesNotMatch(
        prompt,
        pattern,
        `theme "${theme.id}" generated prompt must not leak roster phrase "${label}"`,
      );
    }
  }
});

test("CAT-02: consolidateSafetyLine deduplicates universal negatives while preserving card and IP safety rules", () => {
  assert.equal(consolidateSafetyLine(null), null);
  assert.equal(consolidateSafetyLine(undefined), null);
  assert.equal(consolidateSafetyLine("   "), null);
  assert.equal(consolidateSafetyLine("no logos, no text, no watermark"), null);
  assert.equal(consolidateSafetyLine("no brand logos; no watermarks; no text."), null);

  assert.equal(
    consolidateSafetyLine(
      "no stationery mockup, no logos, no text except the user-supplied greeting, no watermark",
    ),
    "no stationery mockup, no text except the user-supplied greeting",
  );
  assert.equal(
    consolidateSafetyLine(
      "no celebrity likeness, no brand logos, no franchise characters, no frightening imagery, no fixed sample names, no watermark",
    ),
    "no celebrity likeness, no franchise characters, no frightening imagery, no fixed sample names",
  );
  assert.equal(
    consolidateSafetyLine("no readable text, no logos, no watermark"),
    "no readable text",
  );

  // Themes without theme-specific safety clauses omit the redundant Safety: section
  for (const id of ["golden-hour-beach", "vintage-polaroid", "film-noir"]) {
    const prompt = buildGenerationPrompt(getTheme(id), SAMPLE_SUBJECTS, null, null);
    assert.doesNotMatch(prompt, /^Safety:/m, `"${id}" should omit redundant Safety: line`);
  }

  // Card presets retain their Safety: line with card-specific constraints
  const pjsPrompt = buildGenerationPrompt(
    getTheme("card-christmas-matching-pajamas"),
    SAMPLE_SUBJECTS,
    null,
    "Happy Holidays",
  );
  assert.match(pjsPrompt, /^Safety: .*supplied greeting text/m);

  // Representative prompts never repeat logos or watermark across Hard constraints, Style, and Safety
  for (const id of [
    "golden-hour-beach",
    "vintage-polaroid",
    "film-noir",
    "pop-icon-stage-portrait",
    "card-christmas-matching-pajamas",
  ]) {
    const prompt = buildGenerationPrompt(getTheme(id), SAMPLE_SUBJECTS, null, null);
    const logoMatches = prompt.match(/\blogos?\b/gi) ?? [];
    const watermarkMatches = prompt.match(/\bwatermarks?\b/gi) ?? [];
    assert.ok(logoMatches.length <= 1, `"${id}" repeated logos ${logoMatches.length} times`);
    assert.ok(
      watermarkMatches.length <= 1,
      `"${id}" repeated watermark ${watermarkMatches.length} times`,
    );
  }
});
