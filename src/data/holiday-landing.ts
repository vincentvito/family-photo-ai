import { CARDS } from "@/data/cards";
import { OCCASION_PAGES } from "@/data/occasion-pages";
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

/** Order matches `Landing.HolidayCards.designs` in the message files. */
export const HOLIDAY_DESIGNS = [
  { themeId: "christmas-morning", image: "/samples/theme-christmas-morning.jpg" },
  { themeId: "snowy-hygge", image: "/samples/theme-snowy-hygge.jpg" },
  {
    themeId: "neo-deco-holiday-portrait",
    image: "/samples/theme-neo-deco-holiday-portrait-winter.webp",
  },
  { themeId: "card-new-years", image: "/samples/theme-card-new-years.jpg" },
].map((design) => ({ ...design, href: studioHref(design.themeId) }));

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

export const MORE_OCCASION_SLUGS = [
  "grandparents-day",
  "family-reunion",
  "anniversary-gift",
] as const;

export const HOLIDAY_MORE_LINKS = [
  ...MORE_CARD_SLUGS.map((slug) => CARDS.find((card) => card.slug === slug)),
  ...MORE_OCCASION_SLUGS.map((slug) => OCCASION_PAGES.find((page) => page.slug === slug)),
].map((entry, index) => {
  if (!entry) {
    const slug = [...MORE_CARD_SLUGS, ...MORE_OCCASION_SLUGS][index];
    throw new Error(`Holiday landing links to an unknown page: ${slug}`);
  }
  return { href: `/${entry.slug}`, label: entry.name };
});
