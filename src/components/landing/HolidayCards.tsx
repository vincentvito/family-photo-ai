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

        <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-4 lg:gap-6">
          <Reveal className="sm:col-span-2 lg:row-span-2">
            <Link href={CHRISTMAS_CARD_HREF} prefetch={false} className="group block h-full">
              <article className="paper-card-flat flex h-full flex-col p-3 sm:p-4">
                <div className="relative aspect-[4/5] min-h-0 overflow-hidden rounded-[2px] bg-[color:var(--color-line)] lg:aspect-auto lg:flex-1">
                  <Image
                    src={FEATURED_CARD_IMAGE}
                    alt={t("featureAlt")}
                    fill
                    sizes="(min-width: 1024px) 560px, (min-width: 640px) 90vw, 100vw"
                    className="object-cover object-top"
                  />
                </div>
                <div className="flex flex-wrap items-end justify-between gap-4 px-1 pb-1 pt-5">
                  <div>
                    <p className="serif-italic text-3xl leading-none text-[color:var(--color-cranberry)] sm:text-4xl">
                      {t("featureGreeting")}
                    </p>
                    <h3 className="mt-3 font-[family-name:var(--font-sans)] text-base font-semibold tracking-normal">
                      {t("featureName")}
                    </h3>
                    <p className="mt-1 max-w-sm text-sm leading-relaxed text-[color:var(--color-ink-muted)]">
                      {t("featureNote")}
                    </p>
                  </div>
                  <span className="btn btn-coral btn-sm">
                    {t("create")}
                    <Arrow />
                  </span>
                </div>
              </article>
            </Link>
          </Reveal>

          {designs.map((design, index) => (
            <Reveal key={design.href} delay={0.05 + index * 0.05}>
              <Link href={design.href} prefetch={false} className="group block h-full">
                <article className="paper-card-flat flex h-full flex-col p-2.5">
                  <div className="relative aspect-[4/5] overflow-hidden rounded-[2px] bg-[color:var(--color-line)]">
                    <Image
                      src={design.image}
                      alt=""
                      fill
                      sizes="(min-width: 1024px) 270px, (min-width: 640px) 45vw, 100vw"
                      className="object-cover"
                    />
                  </div>
                  <div className="px-1 pb-1.5 pt-3.5">
                    <h3 className="serif text-xl leading-tight tracking-[-0.015em]">
                      {designCopy[index].name}
                    </h3>
                    <p className="mt-1 text-sm leading-snug text-[color:var(--color-ink-muted)]">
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
