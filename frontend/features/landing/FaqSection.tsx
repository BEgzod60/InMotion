"use client";

import { useLanguage } from "@/components/providers/LanguageProvider";
import type { MessageKey } from "@/lib/i18n/messages";
import { useState } from "react";
import { ChevronDown } from "lucide-react";
import { Reveal } from "@/components/ui/Reveal";

// Question/answer texts live in lib/i18n/messages.ts (faq.q1/faq.a1 ...).
const FAQS = [1, 2, 3, 4, 5].map((n) => ({
  question: `faq.q${n}` as MessageKey,
  answer: `faq.a${n}` as MessageKey,
}));

export function FaqSection() {
  const { t } = useLanguage();
  // One item open at a time keeps the list short on mobile.
  const [open, setOpen] = useState<number | null>(0);

  return (
    <section id="faq" className="mx-auto mt-16 max-w-[1320px] scroll-mt-20 px-4 sm:px-6">
      <Reveal className="mx-auto max-w-3xl text-center">
        <p className="text-sm font-semibold text-primary">{t("faq.kicker")}</p>
        <h2 className="mt-1 text-2xl font-bold tracking-tight text-ink sm:text-[1.75rem]">
          {t("faq.title")}
        </h2>
      </Reveal>

      <div className="mx-auto mt-8 flex max-w-3xl flex-col gap-3">
        {FAQS.map(({ question, answer }, index) => {
          const isOpen = open === index;
          return (
            <Reveal key={question} delay={index * 70}>
              <div
                className={`card overflow-hidden transition-all duration-300 ${
                  isOpen
                    ? "border-primary/50 shadow-[0_10px_36px_-18px_rgb(var(--primary)/0.7)]"
                    : "hover:border-primary/30"
                }`}
              >
                <h3>
                  <button
                    type="button"
                    id={`faq-q-${index}`}
                    aria-expanded={isOpen}
                    aria-controls={`faq-a-${index}`}
                    onClick={() => setOpen(isOpen ? null : index)}
                    className="focusable flex w-full items-center justify-between gap-4 px-5 py-4 text-left font-semibold text-ink"
                  >
                    {t(question)}
                    <ChevronDown
                      aria-hidden
                      className={`h-5 w-5 shrink-0 text-primary transition-transform duration-300 ${
                        isOpen ? "rotate-180" : ""
                      }`}
                    />
                  </button>
                </h3>
                {/* Animating grid rows 0fr -> 1fr opens to the content's real
                    height without measuring it in JavaScript. */}
                <div
                  id={`faq-a-${index}`}
                  role="region"
                  aria-labelledby={`faq-q-${index}`}
                  className={`grid transition-[grid-template-rows] duration-300 ease-out ${
                    isOpen ? "grid-rows-[1fr]" : "grid-rows-[0fr]"
                  }`}
                >
                  <div className="overflow-hidden">
                    <p className="px-5 pb-5 text-sm leading-relaxed text-muted">{t(answer)}</p>
                  </div>
                </div>
              </div>
            </Reveal>
          );
        })}
      </div>
    </section>
  );
}
