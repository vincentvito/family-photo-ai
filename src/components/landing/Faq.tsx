"use client";

import Reveal from "@/components/motion/Reveal";
import { useTranslations } from "next-intl";

type FaqItem = {
  question: string;
  answer: string;
};

const englishFaqs: FaqItem[] = [
  {
    question: "What is an AI family photo generator?",
    answer:
      "It is a way to create a finished family portrait from everyday photos you already have. FamilyShoot uses your uploads as visual references, then turns them into a polished portrait, illustration, or card.",
  },
  {
    question: "Can I make a family portrait from separate photos?",
    answer:
      "Yes. Upload separate photos of each person, child, or selected pet, and FamilyShoot combines them into one natural family portrait. It is built for families who do not have one perfect group photo.",
  },
  {
    question: "Why do some images not look exactly like us?",
    answer:
      "AI creates a new picture from your photos in My Family rather than copying and pasting faces. It has to imagine new lighting, angles, expressions, and outfits, so it can sometimes soften a feature, mix up a detail, or miss someone's likeness. Clear, front-facing reference photos with shoulders or full body visible help, and you can regenerate a take when one does not feel right.",
  },
  {
    question: "What kind of reference photo works best?",
    answer:
      "Use a clear, well-lit photo where the person is facing the camera and at least their shoulders are visible. Full body photos are even better because they show height, build, posture, and clothing proportions. Tight head-only crops can still help with the face, but they give the AI less information and can lead to odd body proportions.",
  },
  {
    question: "Can I add a pet or someone missing from the original photo?",
    answer:
      "Yes. Add them to My Family with their own reference photos, then include them in the shoot. This works well for adding a pet, a child, or a family member who was not in the same picture.",
  },
  {
    question: "Can I make AI holiday cards or Christmas cards?",
    answer:
      "Yes. FamilyShoot includes holiday and occasion card styles for Christmas, Hanukkah, Diwali, Eid, Lunar New Year, Easter, birthdays, new babies, graduations, and more.",
  },
  {
    question: "Do I pay before seeing the result?",
    answer:
      "No. You can create a watermarked preview first. Pay only if you want to unlock the high-resolution files.",
  },
  {
    question: "Can I try it for free?",
    answer:
      "Yes. Your first photoshoot can be created as a watermarked free preview. If you love it, buy credits to unlock that exact photoshoot and remove the watermark.",
  },
  {
    question: "Can I buy FamilyShoot credits as a gift?",
    answer:
      "Yes. Choose Buy as gift on a one-time pack. After checkout, you get a private gift code and redeem link that stay available in your Gifts page.",
  },
  {
    question: "Do you email the gift code to the recipient?",
    answer:
      "Not automatically. To avoid unwanted or abusive email sending, the buyer copies the gift code or redeem link and shares it directly by text, email, or card.",
  },
  {
    question: "How does someone redeem a gift code?",
    answer:
      "They sign in or create an account, open the redeem link, or paste the code on the Gift credits page. The shoots are added to their account once the code is redeemed.",
  },
  {
    question: "Can I get a refund after a shoot is created?",
    answer:
      "Once a paid shoot has been unlocked or created, refunds are not available because the image generation work has already run and compute costs have been paid. If something breaks or your shoot fails, contact us and we will help make it right.",
  },
  {
    question: "How long are my photos stored?",
    answer:
      "Generated photos and reference uploads are kept for 14 days on one-time packs. FamilyShoot Pro shoots stay available for 90 days.",
  },
  {
    question: "What happens to inactive accounts?",
    answer:
      "Accounts with no shoots left may be removed after 30 days of inactivity. We send a reminder email first, so you have a chance to come back, download anything you still need, or add a pack before the account is cleared.",
  },
  {
    question: "Do you use my family photos to train AI models?",
    answer:
      "We do not use your photos to train FamilyShoot. Your uploads are used to create the portraits, cards, refinements, and downloads you request, which means they may be processed by our image-generation providers for that job.",
  },
  {
    question: "Can I delete something sooner?",
    answer:
      "Yes. You can remove reference photos and finished images from your studio wherever the app exposes a delete action. Those files are removed from active app storage.",
  },
];

export default function Faq() {
  const t = useTranslations("Landing.Faq");
  const faqs = (t.raw("items") as FaqItem[] | undefined) ?? englishFaqs;
  return (
    <section id="faq" className="scroll-mt-28 px-6 py-20 sm:px-8 sm:py-28">
      <div className="mx-auto grid max-w-6xl gap-10 lg:grid-cols-[0.8fr_1.2fr] lg:gap-16">
        <Reveal>
          <div className="lg:sticky lg:top-36">
            <span className="chip chip-sage">
              <span className="dot dot-sage" />
              {t("chip")}
            </span>
            <h2 className="serif mt-4 text-4xl leading-[1.05] tracking-[-0.025em] sm:text-5xl">
              {t("title")}
            </h2>
          </div>
        </Reveal>

        <Reveal delay={0.06}>
          <div className="divide-y divide-[color:var(--color-line)] border-y border-[color:var(--color-line)]">
            {faqs.map((faq, index) => (
              <details key={faq.question} className="faq-item group" open={index === 0}>
                <summary className="flex items-start justify-between gap-6 py-5 text-left">
                  <h3 className="serif text-xl leading-snug sm:text-[1.35rem]">{faq.question}</h3>
                  <span
                    className="faq-icon mt-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-[color:var(--color-line-strong)] text-[color:var(--color-ink-muted)] group-hover:border-[color:var(--color-ink)] group-hover:text-[color:var(--color-ink)]"
                    aria-hidden
                  >
                    <svg
                      className="h-3.5 w-3.5"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.4"
                      strokeLinecap="round"
                    >
                      <path d="M12 5v14M5 12h14" />
                    </svg>
                  </span>
                </summary>
                <p className="max-w-2xl pb-6 pr-12 text-[0.98rem] leading-relaxed text-[color:var(--color-ink-muted)]">
                  {faq.answer}
                </p>
              </details>
            ))}
          </div>
        </Reveal>
      </div>
    </section>
  );
}
