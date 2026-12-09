import Image from "next/image";
import { getTranslations } from "next-intl/server";
import Link from "@/components/i18n/LocalizedLink";
import Reveal from "@/components/motion/Reveal";
import { CARDS } from "@/data/cards";
import {
  CHRISTMAS_CARD_HREF,
  FEATURED_CARD_IMAGE,
  HOLIDAY_DESIGNS as designs,
  HOLIDAY_MORE_LINKS as moreLinks,
} from "@/data/holiday-landing";
import { CARD_ART_STYLES } from "@/lib/card-art-styles";

const artStylePreviews = CARD_ART_STYLES.filter((style) =>
  style.previewImage.startsWith("/samples/card-art-styles/"),
);

function Arrow() {
  return (
    <svg
      className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-0.5"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.4"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d="M5 12h14M13 6l6 6-6 6" />
    </svg>
  );
}

export default async function HolidayCards() {
  const t = await getTranslations("Landing.HolidayCards");
  const designCopy = t.raw("designs") as { name: string; note: string }[];

  return (
    <section id="cards" className="scroll-mt-28 px-6 py-20 sm:px-8 sm:py-28">
      <div className="mx-auto max-w-6xl">
        <Reveal>
          <div className="flex flex-wrap items-end justify-between gap-6">
            <div>
              <span className="chip bg-[color:var(--color-cranberry-soft)] text-[color:var(--color-cranberry)]">
                <span className="dot bg-[color:var(--color-cranberry)]" />
                {t("chip")}
              </span>
              <h2 className="serif mt-4 max-w-3xl text-4xl leading-[1.05] tracking-[-0.025em] sm:text-6xl">
                {t("titleBefore")}{" "}
                <em className="serif-italic text-[color:var(--color-cranberry)]">
                  {t("titleEmphasis")}
                </em>
              </h2>
            </div>
            <p className="max-w-sm text-sm leading-relaxed text-[color:var(--color-ink-muted)]">
              {t("body")}
            </p>
          </div>
        </Reveal>

        {/* The classic Christmas card, with the art styles every design can be finished in */}
        <Reveal className="mt-12">
          <article className="paper-card-flat grid gap-6 p-3 sm:p-4 md:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] md:gap-10">
            <Link
              href={CHRISTMAS_CARD_HREF}
              prefetch={false}
              className="relative block aspect-[4/5] overflow-hidden rounded-[2px] bg-[color:var(--color-line)] md:aspect-auto md:min-h-[440px]"
              aria-label={t("create")}
            >
              <Image
                src={FEATURED_CARD_IMAGE}
                alt={t("featureAlt")}
                fill
                sizes="(min-width: 1024px) 520px, (min-width: 768px) 45vw, 100vw"
                className="object-cover object-top"
              />
            </Link>
            <div className="flex flex-col justify-center px-1 pb-3 md:py-6 md:pr-8">
              <p className="serif-italic text-4xl leading-none text-[color:var(--color-cranberry)] sm:text-5xl">
                {t("featureGreeting")}
              </p>
              <h3 className="mt-4 font-[family-name:var(--font-sans)] text-base font-semibold tracking-normal">
                {t("featureName")}
              </h3>
              <p className="mt-1 max-w-md text-sm leading-relaxed text-[color:var(--color-ink-muted)]">
                {t("featureNote")}
              </p>

              <p className="small-caps mt-7 text-[color:var(--color-ink-muted)]">
                {t("stylesLabel", { count: CARD_ART_STYLES.length })}
              </p>
              <ul className="mt-3 flex max-w-md gap-2" aria-hidden>
                {artStylePreviews.map((style) => (
                  <li
                    key={style.id}
                    className="relative aspect-square flex-1 overflow-hidden rounded-[var(--radius-sm)] bg-[color:var(--color-line)]"
                  >
                    <Image
                      src={style.previewImage}
                      alt=""
                      fill
                      sizes="72px"
                      className="object-cover"
                    />
                  </li>
                ))}
              </ul>

              <div className="mt-8">
                <Link href={CHRISTMAS_CARD_HREF} prefetch={false} className="group btn btn-coral">
                  {t("create")}
                  <Arrow />
                </Link>
              </div>
            </div>
          </article>
        </Reveal>

        {/* Ten Christmas card presets */}
        <div className="mt-5 grid grid-cols-2 gap-4 sm:gap-5 md:grid-cols-5">
          {designs.map((design, index) => (
            <Reveal key={design.themeId} delay={(index % 5) * 0.04}>
              <Link href={design.href} prefetch={false} className="group block h-full">
                <article className="paper-card-flat flex h-full flex-col p-2">
                  <div className="relative aspect-[2/3] overflow-hidden rounded-[2px] bg-[color:var(--color-line)]">
                    <Image
                      src={design.image}
                      alt=""
                      fill
                      sizes="(min-width: 1024px) 210px, (min-width: 768px) 18vw, 45vw"
                      className="object-cover"
                    />
                  </div>
                  <div className="px-1 pb-1.5 pt-3">
                    <h3 className="serif text-lg leading-tight tracking-[-0.015em]">
                      {designCopy[index].name}
                    </h3>
                    <p className="mt-1 hidden text-[0.82rem] leading-snug text-[color:var(--color-ink-muted)] lg:block">
                      {designCopy[index].note}
                    </p>
                  </div>
                </article>
              </Link>
            </Reveal>
          ))}
        </div>

        <Reveal delay={0.1}>
          <div className="mt-12 flex flex-col gap-4 border-t border-[color:var(--color-line)] pt-8 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex flex-wrap items-center gap-2">
              <span className="small-caps mr-2 text-[color:var(--color-ink-muted)]">
                {t("moreLabel")}
              </span>
              {moreLinks.map((link) => (
                <Link
                  key={link.href}
                  href={link.href}
                  className="rounded-full border border-[color:var(--color-line-strong)] px-3.5 py-1.5 text-sm text-[color:var(--color-ink)] transition-colors hover:border-[color:var(--color-ink)] hover:bg-[color:var(--color-bg-elevated)]"
                >
                  {link.label}
                </Link>
              ))}
            </div>
            <div className="flex shrink-0 flex-wrap gap-x-6 gap-y-2 text-sm font-semibold">
              <Link
                href="/cards"
                className="group inline-flex items-center gap-1.5 text-[color:var(--color-coral-deep)] hover:text-[color:var(--color-coral)]"
              >
                {t("allCards", { count: CARDS.length })}
                <Arrow />
              </Link>
              <Link
                href="/occasions"
                className="group inline-flex items-center gap-1.5 text-[color:var(--color-coral-deep)] hover:text-[color:var(--color-coral)]"
              >
                {t("allOccasions")}
                <Arrow />
              </Link>
            </div>
          </div>
        </Reveal>
      </div>
    </section>
  );
}
