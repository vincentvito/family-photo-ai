import Image from "next/image";
import { getTranslations } from "next-intl/server";
import Link from "@/components/i18n/LocalizedLink";
import { CHRISTMAS_CARD_HREF, CLOSING_CARD_IMAGES } from "@/data/holiday-landing";

function SideCard({ src, className }: { src: string; className: string }) {
  return (
    <div className={`paper-card absolute hidden w-[190px] p-2.5 lg:block ${className}`} aria-hidden>
      <div className="relative aspect-[4/5] overflow-hidden rounded-[2px]">
        <Image src={src} alt="" fill sizes="190px" className="object-cover" />
      </div>
    </div>
  );
}

export default async function ClosingCta() {
  const t = await getTranslations("Landing.ClosingCta");

  return (
    <section className="px-4 pb-20 sm:px-8 sm:pb-28">
      <div className="relative isolate mx-auto max-w-6xl overflow-hidden rounded-[var(--radius-2xl)] bg-[color:var(--color-pine)] px-6 py-16 text-center sm:px-10 sm:py-24">
        <div
          className="absolute inset-0 -z-20"
          aria-hidden
          style={{
            background:
              "radial-gradient(620px 360px at 50% 110%, rgba(255,210,122,0.22), transparent 70%)",
          }}
        />
        <div className="snowfall absolute inset-0 -z-10" aria-hidden />

        <SideCard src={CLOSING_CARD_IMAGES[0]} className="-left-6 top-12 -rotate-[9deg]" />
        <SideCard src={CLOSING_CARD_IMAGES[1]} className="-right-5 bottom-10 rotate-[8deg]" />

        <h2 className="serif mx-auto max-w-2xl text-4xl leading-[1.05] tracking-[-0.025em] text-[color:var(--color-bg)] sm:text-6xl">
          {t("titleBefore")}{" "}
          <em className="serif-italic text-[color:var(--color-foil)]">{t("titleEmphasis")}</em>
        </h2>
        <p className="mx-auto mt-5 max-w-xl text-base leading-relaxed text-[color:rgba(251,248,243,0.78)] sm:text-lg">
          {t("body")}
        </p>
        <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
          <Link href={CHRISTMAS_CARD_HREF} className="btn btn-coral btn-lg">
            {t("cta")}
            <svg
              className="h-4 w-4"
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
          </Link>
          <a
            href="#pricing"
            className="btn btn-lg border border-[color:rgba(251,248,243,0.32)] text-[color:var(--color-bg)] hover:border-[color:var(--color-bg)] hover:bg-[color:rgba(251,248,243,0.08)]"
          >
            {t("secondaryCta")}
          </a>
        </div>
        <p className="mt-4 text-sm text-[color:rgba(251,248,243,0.6)]">{t("note")}</p>
      </div>
    </section>
  );
}
