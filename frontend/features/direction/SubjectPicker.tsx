"use client";

import { useLanguage } from "@/components/providers/LanguageProvider";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Icon } from "@/components/ui/Icon";
import { Reveal } from "@/components/ui/Reveal";
import type { Category } from "@/types/catalog";

const STYLES = [
  { tint: "tint-blue", accent: "acc-blue" },
  { tint: "tint-pink", accent: "acc-pink" },
  { tint: "tint-green", accent: "acc-green" },
  { tint: "tint-violet", accent: "acc-violet" },
  { tint: "tint-amber", accent: "acc-amber" },
];

/** "Fanni tanlang": one card per subject, listing its topics as chips. */
export function SubjectPicker({ subjects }: { subjects: Category[] }) {
  const { tx } = useLanguage();
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {subjects.map((subject, index) => {
        const { tint, accent } = STYLES[index % STYLES.length];
        const topics = tx(subject.description)
          .split(",")
          .map((t) => t.trim())
          .filter(Boolean);
        return (
          <Reveal key={subject.id} delay={(index % 3) * 80}>
            <Link
              href={`/app/category/${subject.slug}`}
              className={`card neon-card focusable group flex h-full flex-col p-5 ${accent}`}
            >
              <div className="flex items-start justify-between">
                <span className={`neon-chip flex h-12 w-12 items-center justify-center rounded-2xl ${tint}`}>
                  <Icon name={subject.icon} className="h-6 w-6" />
                </span>
                <ArrowRight className="h-5 w-5 text-muted transition-transform duration-300 group-hover:translate-x-1 group-hover:text-primary" />
              </div>
              <h3 className="neon-title mt-4 text-lg font-bold text-ink">{tx(subject.name)}</h3>
              <ul className="mt-3 flex flex-wrap gap-2">
                {topics.map((topic) => (
                  <li
                    key={topic}
                    className="rounded-full border border-line bg-surface px-3 py-1 text-xs font-medium text-muted"
                  >
                    {topic}
                  </li>
                ))}
              </ul>
            </Link>
          </Reveal>
        );
      })}
    </div>
  );
}
