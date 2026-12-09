import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import { CARDS } from "../src/data/cards";
import {
  CHRISTMAS_CARD_HREF,
  CLOSING_CARD_IMAGES,
  FEATURED_CARD_IMAGE,
  HERO_CARD_IMAGE,
  HERO_SELFIE_IMAGES,
  HOLIDAY_DESIGNS,
  HOLIDAY_MORE_LINKS,
} from "../src/data/holiday-landing";
import { OCCASION_PAGES } from "../src/data/occasion-pages";
import { VIBES } from "../src/data/vibes";
import { parseStudioIntent } from "../src/lib/studio-intent";
import { THEMES } from "../src/lib/themes";

const root = process.cwd();

function studioParams(href: string) {
  const url = new URL(href, "https://familyshoot.com");
  assert.equal(url.pathname, "/studio/theme");
  return Object.fromEntries(url.searchParams.entries());
}

test("the Christmas hero button opens the Christmas card in the studio", () => {
  const intent = parseStudioIntent(studioParams(CHRISTMAS_CARD_HREF), THEMES);

  assert.deepEqual(intent, { kind: "theme", output: "card", themeId: "card-christmas" });
});

test("every holiday design opens a look that exists in the studio", () => {
  assert.equal(HOLIDAY_DESIGNS.length, 10);

  for (const design of HOLIDAY_DESIGNS) {
    const intent = parseStudioIntent(studioParams(design.href), THEMES);

    assert.ok(intent, `${design.href} must be a valid studio link`);
    assert.equal(intent.kind, "theme");
    assert.equal(intent.kind === "theme" && intent.themeId, design.themeId);
    assert.equal(intent.output, "card", `${design.themeId} must open as a card`);
  }
});

test("holiday designs line up with their copy in every language", () => {
  for (const locale of ["en", "de", "es", "ru", "uk"]) {
    const messages = JSON.parse(readFileSync(join(root, `src/messages/${locale}.json`), "utf8"));

    assert.equal(
      messages.Landing.HolidayCards.designs.length,
      HOLIDAY_DESIGNS.length,
      `${locale} must describe every holiday design`,
    );
  }
});

test("the other-occasion links point at published card and occasion pages", () => {
  const published = new Set([
    ...VIBES.map((vibe) => `/${vibe.slug}`),
    ...CARDS.map((card) => `/${card.slug}`),
    ...OCCASION_PAGES.map((page) => `/${page.slug}`),
  ]);

  assert.ok(HOLIDAY_MORE_LINKS.length > 0);
  for (const link of HOLIDAY_MORE_LINKS) {
    assert.ok(published.has(link.href), `${link.href} must be a published page`);
  }
});

test("the homepage sections the Christmas navigation jumps to still exist", () => {
  const anchors: Record<string, string> = {
    cards: "src/components/landing/HolidayCards.tsx",
    gallery: "src/components/landing/Gallery.tsx",
    how: "src/components/landing/HowItWorks.tsx",
    pricing: "src/components/landing/Pricing.tsx",
    faq: "src/components/landing/Faq.tsx",
  };
  const page = readFileSync(join(root, "src/app/page.tsx"), "utf8");

  for (const [id, file] of Object.entries(anchors)) {
    assert.match(readFileSync(join(root, file), "utf8"), new RegExp(`id="${id}"`));
    assert.match(page, new RegExp(`href: "#${id}"`));
  }
  for (const route of ["gallery", "cards", "occasions"]) {
    assert.ok(existsSync(join(root, `src/app/${route}/page.tsx`)), `/${route} must exist`);
  }
});

test("every image the Christmas edition shows is in the repository", () => {
  const images = [
    HERO_CARD_IMAGE,
    ...HERO_SELFIE_IMAGES,
    FEATURED_CARD_IMAGE,
    ...HOLIDAY_DESIGNS.map((design) => design.image),
    ...CLOSING_CARD_IMAGES,
  ];

  for (const image of images) {
    assert.ok(existsSync(join(root, "public", image)), `${image} must exist in public/`);
  }
});
