"use client";

import { useLanguage } from "@/components/providers/LanguageProvider";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowRight, Flame } from "lucide-react";
import { CountUp } from "@/components/ui/CountUp";
import { levelFor, type WeekDay } from "@/lib/progress";
import type { MessageKey } from "@/lib/i18n/messages";
import type { ContinueOut, DashboardStats } from "@/types/catalog";

const GREETINGS: MessageKey[] = ["mascot.1", "mascot.2", "mascot.3", "mascot.4"];

/**
 * The "U" mascot hovering at the edge of the hero, "saying" a short line in a
 * speech bubble that changes every few seconds. Decorative only (aria-hidden).
 */
function GreetingMascot({ inline = false }: { inline?: boolean }) {
  const { t } = useLanguage();
  const [index, setIndex] = useState(0);

  useEffect(() => {
    const timer = window.setInterval(() => setIndex((i) => (i + 1) % GREETINGS.length), 4500);
    return () => window.clearInterval(timer);
  }, []);

  return (
    // Phone: sits in the flow above the greeting (right-aligned), so it can
    // never cover text. sm+: floats vertically centred at the right edge; the
    // dance animation lives on an inner wrapper so it does not fight the
    // centring transform.
    <div
      className={
        inline
          ? "pointer-events-none relative z-0 w-[76px] shrink-0 sm:hidden"
          : "pointer-events-none absolute right-4 top-1/2 z-0 hidden w-[130px] -translate-y-1/2 sm:block md:right-8 md:w-[180px] lg:right-14 lg:w-[220px]"
      }
      aria-hidden
    >
      {/* The bubble sits OUTSIDE the dancing wrapper: that one squashes and
          rotates, which would resample the text and make it blurry. */}
      <div className="relative">
        {!inline && (
          <>
        {/* yellow neon speech bubble; re-keyed so each new line re-animates */}
        <div className="absolute -top-9 -left-12 z-10 sm:-top-14 sm:-left-16 lg:-left-24">
          <div key={index} className="origin-bottom-right animate-bubble-pop" style={{ animationDelay: index === 0 ? "700ms" : "0ms" }}>
            <div className="animate-bubble-bob">
              <div className="animate-neon-gold relative whitespace-nowrap rounded-full border-2 border-[#ffd23f] bg-[#1a1204] px-4 py-1.5 text-sm font-black uppercase tracking-wider text-[#ffd23f] sm:px-7 sm:py-2.5 sm:text-2xl">
                {t(GREETINGS[index]).split("").map((ch, i) => (
                  <span
                    key={i}
                    className="inline-block animate-letter-in"
                    style={{ animationDelay: `${i * 45}ms` }}
                  >
                    {ch === " " ? "\u00a0" : ch}
                  </span>
                ))}
                {/* sparkles around the bubble */}
                <span className="absolute -right-2 -top-3 animate-sparkle text-base text-[#fff2b0] sm:text-xl">✦</span>
                <span className="absolute -left-2 -bottom-2 animate-sparkle text-xs text-[#ffd23f] sm:text-base" style={{ animationDelay: "0.9s" }}>✦</span>
                {/* tail pointing at the mascot */}
                <span className="absolute -bottom-2 right-7 h-3.5 w-3.5 rotate-45 border-b-2 border-r-2 border-[#ffd23f] bg-[#1a1204] sm:right-10 sm:h-4 sm:w-4" />
              </div>
            </div>
          </div>
        </div>

          </>
        )}

        <div className="relative animate-mascot-dance origin-bottom">
          <div className="absolute inset-x-4 bottom-2 h-1/2 rounded-full bg-sky/30 blur-3xl" />
          <Image
            src="/images/salom-mascot.png"
            alt=""
            width={560}
            height={516}
            priority
            className="relative h-auto w-full select-none drop-shadow-2xl"
          />
        </div>
      </div>
    </div>
  );
}

/**
 * One greeting, one thing to do. The single large button is either "continue
 * your saved test" or "start a new one" — nothing else competes with it.
 */
export function DashboardHero({
  userName,
  stats,
  statsLoading,
  resume,
  week,
}: {
  userName?: string | null;
  stats: DashboardStats | null;
  statsLoading: boolean;
  resume: ContinueOut | null;
  week: WeekDay[];
}) {
  const { t } = useLanguage();
  const firstName = userName?.trim().split(/\s+/)[0] ?? t("hero.fallbackName");
  const unfinished = resume?.exams[0];
  const level = levelFor(stats?.points ?? 0);

  return (
    // Full-bleed: the image runs to both screen edges (and up under the
    // header), while the greeting and the mascot stay in the centred content
    // column. The bottom padding leaves room for the directions card to
    // overlap the image.
    <section className="relative isolate -mt-4 w-screen overflow-hidden bg-navy left-1/2 -translate-x-1/2 sm:-mt-8 lg:-mt-10">
      <Image
        src="/images/hero-bg.png"
        alt=""
        fill
        priority
        sizes="100vw"
        className="-z-20 object-cover object-center"
      />
      <div
        className="absolute inset-0 -z-10 bg-[radial-gradient(1000px_520px_at_80%_20%,rgba(168,85,247,0.4)_0%,rgba(76,29,149,0.86)_45%,rgba(46,16,101,0.96)_100%)]"
        aria-hidden
      />

      <div className="relative mx-auto max-w-[1500px] pb-14 sm:pb-24 lg:pb-40">
      <GreetingMascot />

      <div className="relative z-10 max-w-3xl px-5 lg:max-w-[660px] pb-6 pt-4 sm:px-10 sm:pt-14 sm:pb-0">
        {/* Phone: greeting at the very top with the mascot right beside it. */}
        <div className="flex items-center justify-between gap-3">
          <h1 className="animate-rise-in text-2xl font-extrabold tracking-tight text-white sm:text-5xl">
            {t("hero.hello", { name: firstName })} 👋
          </h1>
          <GreetingMascot inline />
        </div>

        <p
          className="mt-2 animate-rise-in text-sm leading-relaxed sm:mt-4 sm:text-lg text-white/85"
          style={{ animationDelay: "80ms" }}
        >
          {unfinished ? (
            // The test name is bold; the sentence around it is translated.
            t("hero.resume", { test: "\u0000", n: unfinished.answered, total: unfinished.total })
              .split("\u0000")
              .flatMap((part, i) =>
                i === 0 ? [part] : [<strong key="t" className="font-bold text-white">{unfinished.test_name}</strong>, part],
              )
          ) : (
            t("hero.new")
          )}
        </p>

        <Link
          href={unfinished ? `/exam/${unfinished.attempt_id}` : "/app/tests"}
          className="btn-gold focusable group mt-4 h-11 w-full animate-rise-in px-6 text-base sm:mt-8 sm:h-14 sm:w-auto sm:px-8 sm:text-lg hover:-translate-y-0.5"
          style={{ animationDelay: "160ms" }}
        >
          {unfinished ? t("hero.continue") : t("hero.start")}
          <ArrowRight className="h-5 w-5 transition-transform group-hover:translate-x-1" />
        </Link>

        {/* Level and this week at a glance. */}
        <div
          className="mt-4 grid animate-rise-in gap-3 rounded-2xl border border-white/15 bg-white/10 p-3.5 backdrop-blur sm:mt-9 sm:grid-cols-2 sm:gap-5 sm:p-5"
          style={{ animationDelay: "240ms" }}
        >
          <div>
            <p className="flex items-baseline justify-between gap-3 text-white">
              <span className="text-base font-bold sm:text-lg">
                {t("lvl.label", { n: level.number, name: t(level.name) })}
              </span>
            </p>
            <div className="mt-2 h-2 overflow-hidden sm:mt-3 sm:h-2.5 rounded-full bg-white/20">
              <div
                className="h-full rounded-full bg-gradient-to-r from-sky to-[#A78BFA] transition-[width] duration-1000 ease-out"
                style={{ width: statsLoading ? "0%" : `${level.percent}%` }}
              />
            </div>
            <p className="mt-1.5 text-xs text-white/80 sm:mt-2 sm:text-sm">
              <CountUp value={level.points} ready={!statsLoading} className="font-bold text-white" />
              {level.nextAt ? t("lvl.pointsOf", { n: level.nextAt }) : t("lvl.max")}
            </p>
          </div>

          <div>
            <p className="flex items-center gap-2 text-base font-bold text-white sm:text-lg">
              <Flame className="h-5 w-5 text-gold" aria-hidden />
              <CountUp value={stats?.streak_days ?? 0} ready={!statsLoading} /> {t("hero.streak")}
            </p>
            <ul className="mt-2 flex justify-between gap-1 sm:mt-3 sm:justify-start sm:gap-2" aria-label={t("week.last7")}>
              {week.map((day, i) => (
                <li key={i} className="flex flex-col items-center gap-1">
                  <span
                    className={`flex h-7 w-7 items-center justify-center rounded-full text-xs sm:h-8 sm:w-8 font-bold transition-colors ${
                      day.active
                        ? "bg-gold text-[#2b2200]"
                        : "border border-white/25 text-white/60"
                    } ${day.today ? "ring-2 ring-white/70 ring-offset-2 ring-offset-transparent" : ""}`}
                    aria-label={`${t(day.label)}: ${day.active ? t("week.done") : t("week.none")}`}
                  >
                    {day.active ? "✓" : ""}
                  </span>
                  <span className="text-[10px] text-white/70 sm:text-[11px]">{t(day.label)}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
      </div>
    </section>
  );
}
