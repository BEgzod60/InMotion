"use client";

import { useLanguage } from "@/components/providers/LanguageProvider";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight, Trophy } from "lucide-react";
import { Reveal } from "@/components/ui/Reveal";
import type { Category } from "@/types/catalog";

/**
 * Accented directions (Olimpiadalar) get their own wide banner instead of
 * sitting as one more small card among the exam directions. Everything shown
 * comes from the category itself, so renaming it in the admin panel updates
 * the banner.
 */
export function OlympiadBanner({ category }: { category: Category }) {
  const { t, tx } = useLanguage();
  const gold = category.accent ?? "#F5B731";

  return (
    <Reveal className="block">
      <Link
        href={`/app/category/${category.slug}`}
        className="focusable group relative isolate block overflow-hidden rounded-3xl border border-white/10 bg-navy transition-all duration-200 hover:-translate-y-1 hover:shadow-card"
      >
        {/* diamond pattern like the reference banner */}
        <div
          className="absolute inset-0 -z-10 opacity-[0.12]"
          style={{
            backgroundImage:
              "linear-gradient(45deg, #fff 1px, transparent 1px), linear-gradient(-45deg, #fff 1px, transparent 1px)",
            backgroundSize: "34px 34px",
          }}
          aria-hidden
        />
        <div
          className="absolute inset-0 -z-10 bg-[radial-gradient(700px_320px_at_85%_30%,rgba(168,85,247,0.45)_0%,rgba(46,16,101,0)_70%)]"
          aria-hidden
        />

        <div className="relative px-5 py-6 pr-28 sm:px-10 sm:py-9 sm:pr-48 lg:pr-64">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-2.5 py-1 text-xs font-semibold text-white/90">
            <Trophy className="h-3.5 w-3.5" style={{ color: gold }} aria-hidden />
            {t("olymp.badge")}
          </span>
          <h3 className="mt-3 text-2xl font-extrabold tracking-tight text-white sm:text-4xl">
            {tx(category.name)}
          </h3>
          <p className="mt-2 flex items-center gap-2 text-sm font-semibold sm:text-lg" style={{ color: gold }}>
            {tx(category.description) || t("olymp.fallback")}
          </p>

          <div className="mt-4 flex flex-wrap items-center gap-2 text-xs font-semibold text-white/85 sm:mt-5 sm:text-sm">
            <span className="rounded-lg bg-white/10 px-3 py-1.5">{t("olymp.tests", { n: category.exam_count ?? 0 })}</span>
            <span className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-bold text-[#2a1c05]" style={{ backgroundColor: gold }}>
              {t("olymp.view")}
              <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
            </span>
          </div>
        </div>

        {/* Centred a little above the middle; float animation sits on the inner wrapper. */}
        <div
          className="pointer-events-none absolute right-3 top-1/2 w-24 -translate-y-[56%] sm:right-10 sm:w-40 lg:w-52"
          aria-hidden
        >
          <div className="animate-mascot-hover">
            <Image
              src="/images/olimpiada-mascot.png"
              alt=""
              width={520}
              height={520}
              className="h-auto w-full drop-shadow-2xl"
            />
          </div>
        </div>
      </Link>
    </Reveal>
  );
}
