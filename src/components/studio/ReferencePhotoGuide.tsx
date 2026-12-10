import Image from "next/image";

type PhotoGuideExample = {
  src: string;
  alt: string;
  badge: "Best" | "Avoid";
  label: string;
  compactLabel: string;
  good: boolean;
};

const PHOTO_GUIDE_EXAMPLES: readonly PhotoGuideExample[] = [
  {
    src: "/illustrations/photo-guide/good-portrait.jpg",
    alt: "Good example: clear, evenly lit daylight head-and-shoulders portrait of one person looking at the camera.",
    badge: "Best",
    label: "Clear face, even light",
    compactLabel: "Clear & lit",
    good: true,
  },
  {
    src: "/illustrations/photo-guide/bad-far-shadow.jpg",
    alt: "Avoid example: person standing far away in front of a large building with a tiny face.",
    badge: "Avoid",
    label: "Too far away",
    compactLabel: "Too far",
    good: false,
  },
  {
    src: "/illustrations/photo-guide/bad-group.jpg",
    alt: "Avoid example: group photo with multiple overlapping people in the frame.",
    badge: "Avoid",
    label: "Group photos",
    compactLabel: "Group shot",
    good: false,
  },
  {
    src: "/illustrations/photo-guide/bad-sunglasses.jpg",
    alt: "Avoid example: person wearing dark sunglasses and a cap in harsh shadows.",
    badge: "Avoid",
    label: "Sunglasses / glare",
    compactLabel: "Sunglasses",
    good: false,
  },
];

export default function ReferencePhotoGuide({ compact = false }: { compact?: boolean }) {
  return (
    <div
      data-testid="reference-photo-guide"
      className={`rounded-[var(--radius-md)] border border-[color:var(--color-line)] bg-[color:var(--color-bg-elevated)] shadow-[var(--shadow-sm)] ${
        compact ? "p-3" : "p-4"
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <p
          className={`font-semibold text-[color:var(--color-ink)] ${
            compact ? "text-xs" : "text-sm"
          }`}
        >
          Photo tips for best likeness
        </p>
        <span
          className={`font-semibold uppercase tracking-[0.08em] text-[color:var(--color-sage-deep)] ${
            compact ? "text-[0.625rem]" : "text-xs"
          }`}
        >
          1 person · daylight
        </span>
      </div>

      <div className={`grid grid-cols-4 ${compact ? "mt-2 gap-2" : "mt-3 gap-3 sm:grid-cols-4"}`}>
        {PHOTO_GUIDE_EXAMPLES.map((example) => (
          <figure key={example.src} className="min-w-0">
            <div
              className={`relative aspect-[4/5] w-full overflow-hidden rounded-[calc(var(--radius-md)-6px)] border-2 bg-[color:var(--color-bg)] ${
                example.good
                  ? "border-[color:var(--color-sage-deep)]"
                  : "border-[color:var(--color-coral-soft)]"
              }`}
            >
              <Image
                src={example.src}
                alt={example.alt}
                width={400}
                height={500}
                sizes={compact ? "88px" : "(max-width: 640px) 22vw, 140px"}
                className="h-full w-full object-cover"
                priority={false}
              />
              <span
                aria-hidden="true"
                className={`absolute left-1 top-1 inline-flex h-5 w-5 items-center justify-center rounded-full text-[0.6875rem] font-bold text-white shadow-sm ${
                  example.good
                    ? "bg-[color:var(--color-sage-deep)]"
                    : "bg-[color:var(--color-coral-deep)]"
                }`}
              >
                {example.good ? "✓" : "✕"}
              </span>
            </div>
            <figcaption
              className={`mt-1 text-center font-semibold leading-tight ${
                compact ? "text-[0.6875rem]" : "text-xs"
              } ${
                example.good
                  ? "text-[color:var(--color-sage-deep)]"
                  : "text-[color:var(--color-coral-deep)]"
              }`}
            >
              {compact ? example.compactLabel : example.label}
            </figcaption>
          </figure>
        ))}
      </div>

      <p
        className={`text-[color:var(--color-ink-muted)] ${
          compact ? "mt-2 text-xs leading-snug" : "mt-3 text-sm leading-relaxed"
        }`}
      >
        Sharp, evenly lit head-and-shoulders photos of one person give the most accurate faces.
      </p>
    </div>
  );
}
