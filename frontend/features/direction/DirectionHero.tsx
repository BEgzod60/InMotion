"use client";

import { useLanguage } from "@/components/providers/LanguageProvider";
import Image from "next/image";
import Link from "next/link";
import { ChevronLeft, Medal, Sparkles, Star, Trophy } from "lucide-react";
import { Icon } from "@/components/ui/Icon";

/** Navy hero for a direction's own page — same look as the dashboard hero. */
export function DirectionHero({
  icon,
  title,
  description,
  parent,
  accent,
  children,
}: {
  icon: string;
  title: string;
  description?: string | null;
  parent?: { slug: string; name: string } | null;
  /** Hex colour. Switches to a warm, photo-less hero with floating trophies. */
  accent?: string | null;
  children?: React.ReactNode;
}) {
  const { t } = useLanguage();
  if (accent) {
    return (
      <section
        className="relative isolate overflow-hidden rounded-3xl border"
        style={{
          borderColor: `${accent}55`,
          background: `radial-gradient(900px 420px at 88% -10%, ${accent}8c 0%, transparent 60%), radial-gradient(600px 360px at 0% 110%, ${accent}33 0%, transparent 65%), linear-gradient(135deg, #140d02 0%, #2a1c05 55%, #3b2606 100%)`,
        }}
      >
        {/* Floating prizes — slow, offset so they never move in step. */}
        <div className="pointer-events-none absolute inset-0 -z-10 hidden sm:block" aria-hidden>
          <Trophy className="absolute right-[8%] top-[14%] h-24 w-24 animate-float opacity-30" style={{ color: accent }} />
          <Medal className="absolute right-[24%] top-[52%] h-14 w-14 animate-float opacity-25 [animation-delay:1.2s]" style={{ color: accent }} />
          <Star className="absolute right-[40%] top-[16%] h-8 w-8 animate-float opacity-30 [animation-delay:2.4s]" style={{ color: accent }} />
          <Sparkles className="absolute right-[4%] bottom-[10%] h-10 w-10 animate-float opacity-30 [animation-delay:0.6s]" style={{ color: accent }} />
        </div>

        <div className="px-4 py-5 sm:px-10 sm:py-12">
          {parent && (
            <Link
              href={`/app/category/${parent.slug}`}
              className="focusable inline-flex animate-rise-in items-center gap-1 rounded-lg text-sm font-medium text-white/75 hover:text-white"
            >
              <ChevronLeft className="h-4 w-4" aria-hidden />
              {parent.name}
            </Link>
          )}
          <div className="mt-3 flex animate-rise-in items-center gap-3 sm:gap-5" style={{ animationDelay: "80ms" }}>
            <span
              className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl sm:h-20 sm:w-20 sm:rounded-3xl text-[#2a1c05] shadow-[0_0_40px_-4px_var(--glow)]"
              style={{ backgroundColor: accent, ["--glow" as string]: `${accent}aa` }}
            >
              <Icon name={icon} className="h-7 w-7 sm:h-10 sm:w-10" />
            </span>
            <div className="min-w-0">
              <span
                className="inline-block rounded-full border px-3 py-0.5 text-xs font-bold uppercase tracking-widest"
                style={{ borderColor: `${accent}88`, color: accent }}
              >
                {t("dir.special")}
              </span>
              <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-white sm:text-5xl">{title}</h1>
              {description && <p className="mt-2 max-w-xl text-sm text-white/80 sm:text-base">{description}</p>}
            </div>
          </div>
          {children && (
            <div className="mt-4 animate-rise-in sm:mt-6" style={{ animationDelay: "160ms" }}>
              {children}
            </div>
          )}
        </div>
      </section>
    );
  }

  return (
    <section className="relative isolate overflow-hidden rounded-3xl bg-navy">
      <Image
        src="/images/hero-bg.png"
        alt=""
        fill
        priority
        sizes="(max-width: 1024px) 100vw, 1200px"
        className="-z-20 animate-ken-burns object-cover object-center"
      />
      <div
        className="absolute inset-0 -z-10 bg-[radial-gradient(900px_420px_at_85%_0%,rgba(168,85,247,0.45)_0%,rgba(76,29,149,0.86)_50%,rgba(46,16,101,0.96)_100%)]"
        aria-hidden
      />

      <div className="px-4 py-5 sm:px-10 sm:py-10">
        {parent && (
          <Link
            href={`/app/category/${parent.slug}`}
            className="focusable inline-flex animate-rise-in items-center gap-1 rounded-lg text-sm font-medium text-white/75 hover:text-white"
          >
            <ChevronLeft className="h-4 w-4" aria-hidden />
            {parent.name}
          </Link>
        )}
        <div className="mt-3 flex animate-rise-in items-center gap-3 sm:gap-5" style={{ animationDelay: "80ms" }}>
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border sm:h-16 sm:w-16 border-white/25 bg-white/15 text-white shadow-lift backdrop-blur-xl">
            <Icon name={icon} className="h-6 w-6 sm:h-8 sm:w-8" />
          </span>
          <div className="min-w-0">
            <h1 className="text-2xl font-extrabold tracking-tight text-white sm:text-4xl">{title}</h1>
            {description && <p className="mt-1.5 max-w-xl text-sm text-white/80 sm:text-base">{description}</p>}
          </div>
        </div>
        {children && (
          <div className="mt-4 animate-rise-in sm:mt-6" style={{ animationDelay: "160ms" }}>
            {children}
          </div>
        )}
      </div>
    </section>
  );
}
