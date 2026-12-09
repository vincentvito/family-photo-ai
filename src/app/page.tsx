import Hero from "@/components/landing/Hero";
import BeforeAfter from "@/components/landing/BeforeAfter";
import Gallery from "@/components/landing/Gallery";
import PrintKeepsakes from "@/components/landing/PrintKeepsakes";
import OccasionCards from "@/components/landing/OccasionCards";
import ChristmasHero from "@/components/landing/ChristmasHero";
import HolidayCards from "@/components/landing/HolidayCards";
import ClosingCta from "@/components/landing/ClosingCta";
import HowItWorks from "@/components/landing/HowItWorks";
import TrustPrivacy from "@/components/landing/TrustPrivacy";
import GiftCredits from "@/components/landing/GiftCredits";
import Pricing from "@/components/landing/Pricing";
import Faq from "@/components/landing/Faq";
import Footer from "@/components/landing/Footer";
import Nav from "@/components/landing/Nav";
import TrendingAnnouncementBar from "@/components/landing/TrendingAnnouncementBar";
import { getTranslations } from "next-intl/server";
import { getThemeRanking } from "@/lib/admin-queries";
import { daysUntilChristmas } from "@/lib/christmas-season";
import { getHomepageThemeRanking } from "@/lib/homepage-theme-ranking";

async function loadTrendingVibeNames() {
  try {
    const rows = await getThemeRanking(8);
    return rows
      .filter((row) => row.category !== "custom" && row.category !== "unknown")
      .map((row) => ({ id: row.themeId, name: row.name }));
  } catch (error) {
    console.error("Unable to load landing trending vibes", error);
    return [];
  }
}

export const dynamic = "force-dynamic";

async function loadFavoriteThemeIds() {
  try {
    const rows = await getHomepageThemeRanking(6);
    return rows.map((row) => row.themeId);
  } catch (error) {
    console.error("Unable to load homepage favorites", error);
    return [];
  }
}

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ unlockGenerationId?: string }>;
}) {
  const [{ unlockGenerationId }, trendingVibes, favoriteThemeIds] = await Promise.all([
    searchParams,
    loadTrendingVibeNames(),
    loadFavoriteThemeIds(),
  ]);

  // From 1 November to Christmas Day the homepage leads with Christmas cards;
  // the rest of the year it opens on the year-round portrait hero.
  const christmasDays = daysUntilChristmas(new Date());
  const christmasCopy =
    christmasDays === null
      ? null
      : await Promise.all([getTranslations("Nav"), getTranslations("Landing.ChristmasHero")]);

  return (
    <>
      <TrendingAnnouncementBar vibes={trendingVibes} />
      {christmasCopy ? (
        <Nav
          topOffsetClass="top-10"
          tone="dark"
          links={[
            { href: "#cards", label: christmasCopy[1]("navCards") },
            { href: "#gallery", label: christmasCopy[0]("gallery") },
            { href: "#how", label: christmasCopy[0]("how") },
            { href: "#pricing", label: christmasCopy[0]("pricing") },
            { href: "#faq", label: christmasCopy[0]("faq") },
          ]}
        />
      ) : (
        <Nav topOffsetClass="top-10" />
      )}
      <main>
        {christmasDays !== null ? (
          <>
            <ChristmasHero daysLeft={christmasDays} />
            <HolidayCards />
          </>
        ) : (
          <>
            <Hero />
            <OccasionCards />
          </>
        )}
        <HowItWorks />
        <BeforeAfter />
        <Gallery favoriteThemeIds={favoriteThemeIds} />
        <GiftCredits />
        <PrintKeepsakes />
        <TrustPrivacy />
        <Pricing unlockGenerationId={unlockGenerationId} />
        <Faq />
        {christmasDays !== null && <ClosingCta />}
      </main>
      <Footer />
    </>
  );
}
