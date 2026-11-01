"use client";

import { useLanguage } from "@/components/providers/LanguageProvider";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Reveal } from "@/components/ui/Reveal";
import type { Language } from "@/types/catalog";

const ACCENTS = ["acc-blue", "acc-pink", "acc-green", "acc-violet", "acc-amber"];

/** "Tilni tanlang": big flag cards, one per language. */
export function LanguagePicker({ languages }: { languages: Language[] }) {
  const { t } = useLanguage();
  return (
    <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
      {languages.map((language, index) => (
        <Reveal key={language.id} delay={index * 70}>
          <Link
            href={`/app/language/${language.code}`}
            className={`card neon-card focusable group flex h-full flex-col items-center p-10 text-center ${ACCENTS[index % ACCENTS.length]}`}
          >
            <span
              className="text-7xl transition-transform duration-300 group-hover:scale-125 group-hover:-rotate-6"
              aria-hidden
            >
              {language.flag ?? "🌐"}
            </span>
            <h3 className="neon-title mt-5 text-2xl font-bold text-ink">{language.name}</h3>
            {language.native_name && <p className="mt-1 text-lg text-muted">{language.native_name}</p>}
            <span className="mt-5 inline-flex items-center gap-1.5 text-base font-semibold text-primary">
              {t("common.select")}
              <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
            </span>
          </Link>
        </Reveal>
      ))}
    </div>
  );
}
