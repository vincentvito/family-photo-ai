import type { CSSProperties } from "react";
import Image from "next/image";
import { getTranslations } from "next-intl/server";
import LocalizedLink from "@/components/i18n/LocalizedLink";
import { CHRISTMAS_CARD_HREF, HERO_CARD_IMAGE, HERO_SELFIE_IMAGES } from "@/data/holiday-landing";

const customerFaces = [
  "/avatars/hero-customer-1.webp",
  "/avatars/hero-customer-2.webp",
  "/avatars/hero-customer-3.webp",
  "/avatars/hero-customer-4.webp",
];

/** The five phone photos the finished card was made from, tossed down the left edge. */
const selfiePlacement = [
  { left: "3%", top: "1%", rotate: -8 },
  { left: "15%", top: "20%", rotate: 5 },
  { left: "1%", top: "39%", rotate: -4 },
  { left: "14%", top: "58%", rotate: 7 },
  { left: "4%", top: "76%", rotate: -6 },
];
const selfies = HERO_SELFIE_IMAGES.map((src, index) => ({ src, ...selfiePlacement[index] }));

function Arrow({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d="M5 12h14M13 6l6 6-6 6" />
    </svg>
  );
}

function Sparkle({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="currentColor" aria-hidden>
      <path d="M12 2l2.4 6.6L21 11l-6.6 2.4L12 20l-2.4-6.6L3 11l6.6-2.4z" />
    </svg>
  );
}

async function CardTable() {
  const t = await getTranslations("Landing.ChristmasHero");

  return (
    <figure className="mx-auto w-full max-w-[400px] sm:max-w-[520px] lg:max-w-[580px]">
      <div className="@container relative aspect-[100/112] w-full">
        {/* Envelope, peeking out from under the card */}
        <div
          className="absolute right-[7%] top-[12%] aspect-[5/7] w-[60%] -rotate-[7deg] overflow-hidden rounded-[4px] bg-[color:var(--color-kraft)] shadow-[0_24px_50px_-18px_rgba(0,0,0,0.55)]"
          aria-hidden
        >
          <svg
            className="absolute inset-0 h-full w-full text-[color:rgba(31,26,36,0.16)]"
            viewBox="0 0 100 140"
            preserveAspectRatio="none"
            fill="none"
            stroke="currentColor"
            strokeWidth="0.6"
          >
            <path d="M0 0 L50 46 L100 0" />
            <path d="M0 140 L38 92 M100 140 L62 92" />
          </svg>
        </div>

        {/* The finished card */}
        <div className="paper-card absolute right-[1%] top-[2%] w-[61%] rotate-[3deg] p-[2.4%]">
          <div className="relative aspect-[2/3] overflow-hidden rounded-[2px] shadow-[inset_0_0_0_1px_rgba(31,26,36,0.08)]">
            <Image
              src={HERO_CARD_IMAGE}
              alt={t("cardAlt")}
              fill
              priority
              sizes="(min-width: 1024px) 340px, (min-width: 640px) 310px, 62vw"
              className="object-cover"
            />
          </div>
          <div className="px-[2%] pb-[2.5%] pt-[5%] text-center">
            <p className="serif-italic text-[5.6cqw] leading-none text-[color:var(--color-cranberry)]">
              {t("cardGreeting")}
            </p>
            <p className="mt-[2.4cqw] text-[1.75cqw] font-semibold uppercase tracking-[0.2em] text-[color:var(--color-ink-muted)]">
              {t("cardFamily")}
            </p>
          </div>
        </div>

        {/* The phone photos it was made from */}
        {selfies.map((selfie, index) => (
          <div
            key={selfie.src}
            className="settle absolute w-[23%]"
            style={
              {
                left: selfie.left,
                top: selfie.top,
                rotate: `${selfie.rotate}deg`,
                zIndex: 10 + index,
                "--settle-x": "-22px",
                "--settle-y": "10px",
                "--settle-delay": `${120 + index * 70}ms`,
              } as CSSProperties
            }
          >
            <div className="bg-white p-[5%] pb-[16%] shadow-[0_10px_22px_-8px_rgba(0,0,0,0.5)]">
              <div className="relative aspect-square overflow-hidden">
                <Image
                  src={selfie.src}
                  alt=""
                  fill
                  sizes="(min-width: 1024px) 130px, 24vw"
                  className="object-cover"
                />
              </div>
            </div>
          </div>
        ))}
      </div>

      <figcaption className="mt-5 flex items-center justify-center gap-2 whitespace-nowrap text-[0.6rem] font-semibold uppercase tracking-[0.1em] text-[color:rgba(251,248,243,0.72)] sm:gap-3 sm:text-xs sm:tracking-[0.16em]">
        <span>{t("photosIn")}</span>
        <span className="text-[color:var(--color-foil)]">
          <Arrow className="h-4 w-4" />
        </span>
        <span className="text-[color:var(--color-foil)]">{t("cardOut")}</span>
      </figcaption>
    </figure>
  );
}

async function TestimonialRibbon() {
  const t = await getTranslations("Hero");
  const testimonials = t.raw("testimonials") as string[];
  const items = [...testimonials, ...testimonials];

  return (
    <div
      className="relative border-t border-[color:rgba(251,248,243,0.1)] bg-[color:var(--color-pine-deep)] py-5"
      role="region"
      aria-label={t("marqueeLabel")}
    >
      <div className="marquee-mask overflow-hidden">
        <div className="marquee-track flex w-max items-center [--marquee-duration:110s]">
          {items.map((quote, index) => (
            <figure
              key={`${quote}-${index}`}
              className="flex shrink-0 items-center"
              aria-hidden={index >= testimonials.length}
            >
              <blockquote className="serif-italic max-w-[min(84vw,620px)] whitespace-normal px-7 text-base leading-snug text-[color:rgba(251,248,243,0.86)] sm:text-lg">
                &ldquo;{quote}&rdquo;
              </blockquote>
              <Sparkle className="h-3 w-3 shrink-0 text-[color:var(--color-foil)]" />
            </figure>
          ))}
        </div>
      </div>
    </div>
  );
}

async function ProofRow({ className = "" }: { className?: string }) {
  const stats = await getTranslations("Hero");

  return (
    <div
      className={`flex-wrap items-center gap-x-4 gap-y-3 border-t border-[color:rgba(251,248,243,0.14)] pt-6 text-sm text-[color:rgba(251,248,243,0.78)] ${className}`}
    >
      <div className="flex -space-x-2" aria-hidden>
        {customerFaces.map((src) => (
          <span
            key={src}
            className="relative inline-block h-8 w-8 overflow-hidden rounded-full border-2 border-[color:var(--color-pine)] bg-[color:var(--color-pine-deep)]"
          >
            <Image src={src} alt="" fill sizes="32px" className="object-cover" />
          </span>
        ))}
      </div>
      <span>{stats("customers")}</span>
      <span
        className="hidden h-1 w-1 rounded-full bg-[color:rgba(251,248,243,0.4)] sm:inline-block"
        aria-hidden
      />
      <span>{stats("rating")}</span>
      <LocalizedLink
        href="/gallery"
        className="font-semibold text-[color:var(--color-foil)] underline decoration-[color:rgba(227,194,122,0.4)] underline-offset-4 transition-colors hover:text-white"
      >
        {stats("seeCreated")}
      </LocalizedLink>
    </div>
  );
}

export default async function ChristmasHero({ daysLeft }: { daysLeft: number }) {
  const t = await getTranslations("Landing.ChristmasHero");

  return (
    <section className="relative isolate overflow-hidden bg-[color:var(--color-pine)] text-[color:var(--color-bg)]">
      {/* Candle-warm glow behind the card, cool depth toward the corners */}
      <div
        className="absolute inset-0 -z-20"
        aria-hidden
        style={{
          background:
            "radial-gradient(720px 560px at 76% 46%, rgba(255,210,122,0.2), transparent 68%), radial-gradient(900px 520px at 8% 0%, rgba(138,174,155,0.18), transparent 62%), linear-gradient(180deg, #15362c 0%, #123026 100%)",
        }}
      />
      <div className="snowfall absolute inset-0 -z-10" aria-hidden />

      <div className="mx-auto grid w-full max-w-[1240px] items-center gap-12 px-6 pb-16 pt-36 sm:px-8 sm:pt-44 lg:grid-cols-[1.02fr_1fr] lg:gap-10 lg:pb-24">
        <div className="max-w-[600px]">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
            <span className="text-xs font-semibold uppercase tracking-[0.18em] text-[color:var(--color-foil)]">
              {t("eyebrow")}
            </span>
            <span className="inline-flex items-center gap-2 rounded-full border border-[color:rgba(227,194,122,0.38)] bg-[color:rgba(227,194,122,0.1)] px-3 py-1 text-xs font-semibold text-[color:var(--color-foil)]">
              <Sparkle className="h-3 w-3" />
              {daysLeft === 0 ? t("countdownToday") : t("countdown", { days: daysLeft })}
            </span>
          </div>

          <h1 className="serif mt-6 text-balance text-[2.75rem] leading-[1.02] text-[color:var(--color-bg)] sm:text-6xl lg:text-[4.5rem]">
            {t("titleBefore")}{" "}
            <em className="serif-italic text-[color:var(--color-foil)]">{t("titleEmphasis")}</em>
          </h1>

          <p className="mt-6 max-w-[540px] text-base leading-relaxed text-[color:rgba(251,248,243,0.8)] sm:text-lg">
            {t("body")}
          </p>

          <div className="mt-8 flex flex-wrap items-center gap-3">
            <LocalizedLink href={CHRISTMAS_CARD_HREF} className="btn btn-coral btn-lg">
              {t("primaryCta")}
              <Arrow />
            </LocalizedLink>
            <a
              href="#cards"
              className="btn btn-lg border border-[color:rgba(251,248,243,0.32)] text-[color:var(--color-bg)] hover:border-[color:var(--color-bg)] hover:bg-[color:rgba(251,248,243,0.08)]"
            >
              {t("secondaryCta")}
            </a>
          </div>

          <p className="mt-4 max-w-[520px] text-sm leading-relaxed text-[color:rgba(251,248,243,0.62)]">
            {t("note")}
          </p>

          <ProofRow className="mt-9 hidden lg:flex" />
        </div>

        <CardTable />
        <ProofRow className="flex lg:hidden" />
      </div>

      <TestimonialRibbon />
    </section>
  );
}
