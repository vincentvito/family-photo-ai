import assert from "node:assert/strict";
import { existsSync, statSync } from "node:fs";
import test from "node:test";
import { CARDS } from "../src/data/cards";
import { HOLIDAY_DESIGN_THEME_IDS } from "../src/data/holiday-landing";
import {
  CARD_ART_STYLES,
  buildCardArtStyleDirective,
  resolveCardArtStyleSelections,
} from "../src/lib/card-art-styles";
import { buildGenerationPrompt } from "../src/lib/prompts";
import { buildGenerationPredictionPrompts } from "../src/lib/replicate/generate";
import {
  getStudioIntentDestination,
  getStudioNavigationHref,
  parseStudioIntent,
  studioSearchParamsFromUrl,
} from "../src/lib/studio-intent";
import { getThemeDetailHref } from "../src/lib/theme-detail-links";
import { getThemeStudioHref } from "../src/lib/theme-links";
import { THEME_VARIATION_PROMPTS, getThemeVariationPrompts } from "../src/lib/theme-variations";
import { THEMES, getRequiredCardTextError, getTheme, themesByCategory } from "../src/lib/themes";
import { buildVibeSelectionPlan } from "../src/lib/vibe-selection-plan";

const PRESET_IDS = [...HOLIDAY_DESIGN_THEME_IDS];
const GREETING = "Merry Christmas from the Rossi family";
const subjects = [
  { personId: "p1", name: "Anna", role: "adult" as const, referencePaths: ["uploads/p1/a.jpg"] },
  { personId: "p2", name: "Marco", role: "adult" as const, referencePaths: ["uploads/p2/a.jpg"] },
  { personId: "p3", name: "Leo", role: "child" as const, referencePaths: ["uploads/p3/a.jpg"] },
  { personId: "p4", name: "Biscotto", role: "pet" as const, referencePaths: ["uploads/p4/a.jpg"] },
];

function studioParams(href: string) {
  return studioSearchParamsFromUrl(new URL(href, "https://familyshoot.com").searchParams);
}

test("there are ten Christmas card presets and each is a complete card look", () => {
  assert.equal(PRESET_IDS.length, 10);
  assert.equal(new Set(PRESET_IDS).size, 10);

  for (const id of PRESET_IDS) {
    const theme = getTheme(id);

    assert.match(id, /^card-christmas-/);
    assert.equal(theme.category, "card", id);
    assert.equal(theme.aspectRatio, "2:3", id);
    assert.equal(theme.acceptsCardText, true, `${id} must offer the greeting field`);
    assert.equal(theme.supportsPets, true, id);
    assert.equal(getRequiredCardTextError(theme, null), null, `${id} greeting stays optional`);
    for (const field of ["scene", "composition", "safety"] as const) {
      assert.ok(theme.spec[field]?.trim(), `${id} needs spec.${field}`);
    }
    assert.match(theme.spec.composition ?? "", /supplied greeting text/, id);
    assert.ok(THEME_VARIATION_PROMPTS[id], `${id} needs its own four variations`);

    const cover = theme.coverImage.replace(/^\/+/, "public/");
    assert.ok(existsSync(cover), `${theme.coverImage} must exist`);
    assert.ok(statSync(cover).size <= 400 * 1024, `${theme.coverImage} must stay under 400 KB`);
  }
});

test("Christmas presets lead the card picker, right after the classic Christmas card", () => {
  const cardIds = themesByCategory().card.map((theme) => theme.id);

  assert.deepEqual(cardIds.slice(0, 11), ["card-christmas", ...PRESET_IDS]);
});

test("each preset has a detail page that points back to the same studio look", () => {
  for (const id of PRESET_IDS) {
    const theme = getTheme(id);
    const page = CARDS.find((card) => card.themeId === id);

    assert.ok(page, `${id} needs a card page`);
    assert.equal(getThemeDetailHref(theme), `/${page.slug}`);
    assert.equal(page.image, theme.coverImage, `${id} page and picker must share a cover`);
    assert.ok(page.related.includes("christmas-family-cards"), `${id} links to the Christmas hub`);
  }
});

test("a visitor's chosen preset survives every studio step", () => {
  for (const id of PRESET_IDS) {
    const href = getThemeStudioHref(getTheme(id));
    const params = studioParams(href);
    const intent = parseStudioIntent(params, THEMES);

    assert.deepEqual(intent, { kind: "theme", output: "card", themeId: id });

    // No photos yet: go add the family first, keeping the card.
    assert.equal(getStudioIntentDestination(intent, []), `/studio/roster?output=card&card=${id}`);
    // Photos already uploaded: straight to finishing the card.
    assert.equal(getStudioIntentDestination(intent, [{ photos: [{}] }]), href);

    // Stepper links and the sign-in detour carry the same card along.
    assert.equal(
      getStudioNavigationHref("/studio/roster", params),
      `/studio/roster?output=card&card=${id}`,
    );
    assert.equal(
      getStudioNavigationHref("/studio/output", params),
      `/studio/output?output=card&card=${id}`,
    );
    assert.equal(getStudioNavigationHref("/studio/theme", params), href);
    assert.equal(
      getStudioNavigationHref("/sign-in?next=/studio/roster", params),
      `/sign-in?next=${encodeURIComponent(href)}`,
    );

    // A card can never be opened as a photoshoot by editing the link.
    assert.equal(parseStudioIntent({ output: "photoshoot", card: id }, THEMES)?.output, "card");
    assert.equal(parseStudioIntent({ output: "card", theme: id }, THEMES)?.output, "card");
  }
});

test("generation plans four takes of the chosen preset with greeting, cast and art style", () => {
  for (const id of PRESET_IDS) {
    const theme = getTheme(id);
    const plan = buildVibeSelectionPlan([id], THEMES);

    assert.deepEqual(
      plan.map((slot) => slot.themeId),
      [id, id, id, id],
    );

    const basePrompt = buildGenerationPrompt(theme, subjects, null, GREETING);
    assert.match(basePrompt, new RegExp(`render the exact text "${GREETING}"`), id);
    assert.match(basePrompt, /Aspect ratio: 2:3\./, id);
    assert.match(basePrompt, /Safety: /, id);
    assert.doesNotMatch(
      basePrompt,
      /family of (three|four|five)/i,
      `${id} must not hardcode a cast`,
    );

    const variations = getThemeVariationPrompts(id, theme.category);
    const slotPrompts = buildGenerationPredictionPrompts({
      basePrompt,
      aspectRatio: theme.aspectRatio,
      variationPrompts: variations,
    });

    assert.equal(slotPrompts.length, 4);
    slotPrompts.forEach((prompt, index) => {
      // The builder normalises crop wording, so match each take by its label.
      const label = variations[index].split(":")[0];
      assert.ok(prompt.includes(`Shot detail: ${label}:`), `${id} slot ${index + 1}: ${label}`);
      assert.ok(prompt.includes(GREETING), `${id} slot ${index + 1} keeps the greeting`);
      assert.match(prompt, /Selected pet references are required cast members/, id);
      assert.doesNotMatch(prompt, /Scene pressure: complex scene/, `${id} slot ${index + 1}`);
    });
    assert.equal(new Set(slotPrompts).size, 4, `${id} takes must differ`);
  }

  // Every art style the card step offers can be applied to any slot.
  const styles = resolveCardArtStyleSelections("watercolor", ["default", "storybook"], 4);
  assert.deepEqual(styles, ["watercolor", "storybook", "watercolor", "watercolor"]);
  for (const style of CARD_ART_STYLES) {
    assert.match(buildCardArtStyleDirective(style), /Keep the selected card layout, greeting text/);
  }
});

test("preset prompts stay brand-safe and leave the cast to the roster", () => {
  const blocked =
    /\b(Santa Claus|Grinch|Elf on the Shelf|Rudolph|Frosty|Disney|Pixar|Hallmark|Coca-Cola|Starbucks|IKEA|beer|wine|cocktail|champagne flute)\b/i;

  for (const id of PRESET_IDS) {
    const theme = getTheme(id);
    const text = [
      theme.name,
      theme.blurb,
      ...Object.values(theme.spec),
      ...getThemeVariationPrompts(id, theme.category),
    ].join(" ");

    assert.doesNotMatch(text, blocked, id);
    assert.doesNotMatch(
      text,
      /\b(two|three|four|five) (people|adults|children|kids|family members)\b/i,
      id,
    );
    assert.doesNotMatch(text, /\buploaded\b/i, id);
  }
});
