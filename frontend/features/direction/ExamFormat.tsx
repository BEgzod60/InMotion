"use client";

import Link from "next/link";
import { ArrowRight, Clock } from "lucide-react";
import { Icon } from "@/components/ui/Icon";
import { Reveal } from "@/components/ui/Reveal";
import type { ExamPart } from "@/types/catalog";

const SECTION_ACCENTS = [
  { tint: "tint-blue", accent: "acc-blue" },
  { tint: "tint-violet", accent: "acc-violet" },
  { tint: "tint-green", accent: "acc-green" },
  { tint: "tint-amber", accent: "acc-amber" },
  { tint: "tint-pink", accent: "acc-pink" },
];

/** "<minutes> daqiqa • <detail>", skipping whichever half is missing. */
function sectionMeta(part: ExamPart): string {
  return [part.duration_minutes ? `${part.duration_minutes} daqiqa` : null, part.detail]
    .filter(Boolean)
    .join(" • ");
}

/** The exam's published format: a full-mock banner, then one card per section. */
export function ExamFormat({
  parts,
  categorySlug,
  examsAnchor,
}: {
  parts: ExamPart[];
  categorySlug: string;
  examsAnchor: string;
}) {
  const full = parts.find((p) => p.kind === "full");
  const sections = parts.filter((p) => p.kind === "section");

  return (
    <div className="flex flex-col gap-4">
      {full && (
        <Reveal>
          <div className="relative isolate overflow-hidden rounded-3xl bg-gradient-to-br from-[#3B82F6] via-[#5B6CF6] to-[#8B5CF6] p-6 text-white shadow-[0_24px_70px_-28px_rgba(91,108,246,0.75)] sm:p-8">
            <div className="absolute -right-10 -top-16 -z-10 h-64 w-64 rounded-full bg-white/20 blur-3xl" aria-hidden />
            <div className="absolute -bottom-24 left-1/3 -z-10 h-64 w-64 rounded-full bg-[#22D3EE]/30 blur-3xl" aria-hidden />
            <div className="flex flex-wrap items-center justify-between gap-5">
              <div className="flex items-center gap-4">
                <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-white/20 backdrop-blur">
                  <Icon name={full.icon} className="h-7 w-7" />
                </span>
                <div>
                  <h3 className="text-3xl font-extrabold tracking-tight">{full.title}</h3>
                  <p className="mt-1 text-lg text-white/85">
                    {[full.summary, full.detail].filter(Boolean).join(" • ")}
                  </p>
                </div>
              </div>
              <a
                href={`#${examsAnchor}`}
                className="btn focusable group h-11 bg-white px-5 text-[#3B4FD8] shadow-lift hover:-translate-y-0.5 hover:bg-white/95"
              >
                Testlarni ko&apos;rish
                <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
              </a>
            </div>
          </div>
        </Reveal>
      )}

      {sections.length > 0 && (
        <div className="grid gap-6 sm:grid-cols-2 xl:grid-cols-4">
          {sections.map((part, index) => {
            const { tint, accent } = SECTION_ACCENTS[index % SECTION_ACCENTS.length];
            return (
              <Reveal key={part.id} delay={index * 80}>
                <Link
                  href={`/app/category/${categorySlug}/${part.slug}`}
                  className={`card neon-card focusable block h-full p-7 ${accent}`}
                >
                  <span className={`neon-chip flex h-16 w-16 items-center justify-center rounded-2xl ${tint}`}>
                    <Icon name={part.icon} className="h-8 w-8" />
                  </span>
                  <h3 className="neon-title mt-5 text-2xl font-bold text-ink">{part.title}</h3>
                  <p className="mt-3 flex items-center gap-2 text-base text-muted">
                    <Clock className="h-5 w-5 shrink-0" aria-hidden />
                    {sectionMeta(part)}
                  </p>
                </Link>
              </Reveal>
            );
          })}
        </div>
      )}
    </div>
  );
}
