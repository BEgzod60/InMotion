"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowRight, Flame } from "lucide-react";
import { CountUp } from "@/components/ui/CountUp";
import { levelFor, type WeekDay } from "@/lib/progress";
import type { ContinueOut, DashboardStats } from "@/types/catalog";

const GREETINGS = ["Salom!", "Xush kelibsiz!", "Boshladikmi?", "Siz uddalaysiz!"];

/**
 * The "U" mascot hovering at the edge of the hero, "saying" a short line in a
 * speech bubble that changes every few seconds. Decorative only (aria-hidden).
 */
function GreetingMascot() {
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
      className="pointer-events-none relative z-0 ml-auto mr-4 mt-10 w-[84px] sm:absolute sm:right-4 sm:top-1/2 sm:m-0 sm:w-[130px] sm:-translate-y-1/2 md:right-8 md:w-[180px] lg:right-14 lg:w-[220px]"
      aria-hidden
    >
      {/* The bubble sits OUTSIDE the dancing wrapper: that one squashes and
          rotates, which would resample the text and make it blurry. */}
      <div className="relative">
        {/* yellow neon speech bubble; re-keyed so each new line re-animates */}
        <div className="absolute -top-9 -left-12 z-10 sm:-top-14 sm:-left-16 lg:-left-24">
          <div key={index} className="origin-bottom-right animate-bubble-pop" style={{ animationDelay: index === 0 ? "700ms" : "0ms" }}>
            <div className="animate-bubble-bob">
              <div className="animate-neon-gold relative whitespace-nowrap rounded-full border-2 border-[#ffd23f] bg-[#1a1204] px-4 py-1.5 text-sm font-black uppercase tracking-wider text-[#ffd23f] sm:px-7 sm:py-2.5 sm:text-2xl">
                {GREETINGS[index].split("").map((ch, i) => (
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
  const firstName = userName?.trim().split(/\s+/)[0] ?? "o'quvchi";
  const unfinished = resume?.exams[0];
  const level = levelFor(stats?.points ?? 0);

  return (
    <section className="relative isolate overflow-hidden rounded-3xl bg-navy">
      <Image
        src="/images/hero-bg.png"
        alt=""
        fill
        priority
        sizes="(max-width: 1024px) 100vw, 1200px"
        className="-z-20 object-cover object-center"
      />
      <div
        className="absolute inset-0 -z-10 bg-[radial-gradient(1000px_520px_at_80%_20%,rgba(21,101,232,0.4)_0%,rgba(10,53,127,0.86)_45%,rgba(3,27,83,0.96)_100%)]"
        aria-hidden
      />

      <GreetingMascot />

      <div className="relative z-10 max-w-3xl px-5 lg:max-w-[660px] pb-6 pt-3 sm:px-10 sm:py-14">
        <h1 className="animate-rise-in text-2xl font-extrabold tracking-tight text-white sm:text-5xl">
          Salom, {firstName}! 👋
        </h1>

        <p
          className="mt-4 animate-rise-in text-lg leading-relaxed text-white/85"
          style={{ animationDelay: "80ms" }}
        >
          {unfinished ? (
            <>
              <strong className="font-bold text-white">{unfinished.test_name}</strong> testida{" "}
              {unfinished.answered} ta savolga javob berdingiz. Davom eting.
            </>
          ) : (
            "Yangi test boshlang va ballingizni oshiring."
          )}
        </p>

        <Link
          href={unfinished ? `/exam/${unfinished.attempt_id}` : "/app/tests"}
          className="btn-gold focusable group mt-8 h-14 animate-rise-in px-8 text-lg hover:-translate-y-0.5"
          style={{ animationDelay: "160ms" }}
        >
          {unfinished ? "Testni davom ettirish" : "Yangi test boshlash"}
          <ArrowRight className="h-5 w-5 transition-transform group-hover:translate-x-1" />
        </Link>

        {/* Level and this week at a glance. */}
        <div
          className="mt-9 grid animate-rise-in gap-5 rounded-2xl border border-white/15 bg-white/10 p-5 backdrop-blur sm:grid-cols-2"
          style={{ animationDelay: "240ms" }}
        >
          <div>
            <p className="flex items-baseline justify-between gap-3 text-white">
              <span className="text-lg font-bold">
                {level.number}-daraja · {level.name}
              </span>
            </p>
            <div className="mt-3 h-2.5 overflow-hidden rounded-full bg-white/20">
              <div
                className="h-full rounded-full bg-gradient-to-r from-sky to-[#A78BFA] transition-[width] duration-1000 ease-out"
                style={{ width: statsLoading ? "0%" : `${level.percent}%` }}
              />
            </div>
            <p className="mt-2 text-sm text-white/80">
              <CountUp value={level.points} ready={!statsLoading} className="font-bold text-white" />
              {level.nextAt ? ` / ${level.nextAt} ball` : " ball · eng yuqori daraja!"}
            </p>
          </div>

          <div>
            <p className="flex items-center gap-2 text-lg font-bold text-white">
              <Flame className="h-5 w-5 text-gold" aria-hidden />
              <CountUp value={stats?.streak_days ?? 0} ready={!statsLoading} /> kunlik streak
            </p>
            <ul className="mt-3 flex gap-2" aria-label="Oxirgi 7 kun">
              {week.map((day, i) => (
                <li key={i} className="flex flex-col items-center gap-1">
                  <span
                    className={`flex h-8 w-8 items-center justify-center rounded-full text-xs font-bold transition-colors ${
                      day.active
                        ? "bg-gold text-[#2b2200]"
                        : "border border-white/25 text-white/60"
                    } ${day.today ? "ring-2 ring-white/70 ring-offset-2 ring-offset-transparent" : ""}`}
                    aria-label={`${day.label}: ${day.active ? "mashq qilindi" : "mashq yo'q"}`}
                  >
                    {day.active ? "✓" : ""}
                  </span>
                  <span className="text-[11px] text-white/70">{day.label}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </section>
  );
}
