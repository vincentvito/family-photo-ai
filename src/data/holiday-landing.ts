import { CARDS } from "@/data/cards";
import { OCCASION_PAGES } from "@/data/occasion-pages";
import { VIBES } from "@/data/vibes";
import { getThemeStudioHref } from "@/lib/theme-links";
import { THEMES } from "@/lib/themes";

/** Every destination the Christmas edition of the homepage links to, kept in one
 *  place so a test can prove none of them is broken. */

function studioHref(themeId: string) {
  const theme = THEMES.find((entry) => entry.id === themeId);
  if (!theme) throw new Error(`Holiday landing links to an unknown theme: ${themeId}`);
  return getThemeStudioHref(theme);
}

export const CHRISTMAS_CARD_THEME_ID = "card-christmas";
export const CHRISTMAS_CARD_HREF = studioHref(CHRISTMAS_CARD_THEME_ID);

export const HERO_CARD_IMAGE = "/cards-landing/hero-christmas-family-dog.jpg";
export const HERO_SELFIE_IMAGES = [
  "/cards-landing/hero-selfie-dad-airport.jpg",
  "/cards-landing/hero-selfie-mom-kitchen.jpg",
  "/cards-landing/hero-selfie-kid-pjs.jpg",
  "/cards-landing/hero-selfie-toddler.jpg",
  "/cards-landing/hero-selfie-dog.jpg",
] as const;

export const FEATURED_CARD_IMAGE = "/samples/theme-card-christmas.jpg";

/** The ten Christmas card presets. Order matches `Landing.HolidayCards.designs`
 *  in the message files; covers come from the theme catalog. */
export const HOLIDAY_DESIGN_THEME_IDS = [
  "card-christmas-matching-pajamas",
  "card-christmas-tree-farm",
  "card-christmas-gingerbread-kitchen",
  "card-christmas-fireside-stockings",
  "card-christmas-nordic-minimal",
  "card-christmas-black-gold",
  "card-christmas-vintage-postcard",
  "card-christmas-market-lights",
  "card-christmas-funny-sweaters",
  "card-christmas-beach",
] as const;

export const HOLIDAY_DESIGNS = HOLIDAY_DESIGN_THEME_IDS.map((themeId) => {
  const theme = THEMES.find((entry) => entry.id === themeId);
  if (!theme) throw new Error(`Holiday landing links to an unknown theme: ${themeId}`);
  return { themeId, image: theme.coverImage, href: getThemeStudioHref(theme) };
});

export const CLOSING_CARD_IMAGES = [
  "/samples/theme-card-christmas-photo.jpg",
  "/samples/theme-christmas-morning.jpg",
] as const;

export const MORE_CARD_SLUGS = [
  "hanukkah-family-cards",
  "new-years-family-cards",
  "birthday-family-cards",
  "newborn-family-cards",
  "anniversary-family-cards",
] as const;

/** Christmas portrait looks (not cards) that sit next to the card presets. */
export const MORE_VIBE_SLUGS = [
  "christmas-morning-family-photos",
  "snowy-hygge-family-photos",
] as const;

export const MORE_OCCASION_SLUGS = ["grandparents-day", "family-reunion"] as const;

const morePages = [
  ...MORE_VIBE_SLUGS.map((slug) => [slug, VIBES.find((vibe) => vibe.slug === slug)] as const),
  ...MORE_CARD_SLUGS.map((slug) => [slug, CARDS.find((card) => card.slug === slug)] as const),
  ...MORE_OCCASION_SLUGS.map(
    (slug) => [slug, OCCASION_PAGES.find((page) => page.slug === slug)] as const,
  ),
];

export const HOLIDAY_MORE_LINKS = morePages.map(([slug, entry]) => {
  if (!entry) throw new Error(`Holiday landing links to an unknown page: ${slug}`);
  return { href: `/${entry.slug}`, label: entry.name };
});
