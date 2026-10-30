"use client";

import Image from "next/image";
import Link from "next/link";
import { ArrowRight, Flame } from "lucide-react";
import { CountUp } from "@/components/ui/CountUp";
import { levelFor, type WeekDay } from "@/lib/progress";
import type { ContinueOut, DashboardStats } from "@/types/catalog";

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

      <div className="max-w-3xl px-5 py-6 sm:px-10 sm:py-14">
        <h1 className="animate-rise-in text-2xl font-extrabold tracking-tight text-white sm:text-5xl">
          Salom, {firstName}! 👋
        </h1>

        <p
          className="mt-2 animate-rise-in text-sm leading-relaxed sm:mt-4 sm:text-lg text-white/85"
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
          className="btn-gold focusable group mt-4 h-11 w-full animate-rise-in px-6 text-base sm:mt-8 sm:h-14 sm:w-auto sm:px-8 sm:text-lg hover:-translate-y-0.5"
          style={{ animationDelay: "160ms" }}
        >
          {unfinished ? "Testni davom ettirish" : "Yangi test boshlash"}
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
                {level.number}-daraja · {level.name}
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
              {level.nextAt ? ` / ${level.nextAt} ball` : " ball · eng yuqori daraja!"}
            </p>
          </div>

          <div>
            <p className="flex items-center gap-2 text-base font-bold text-white sm:text-lg">
              <Flame className="h-5 w-5 text-gold" aria-hidden />
              <CountUp value={stats?.streak_days ?? 0} ready={!statsLoading} /> kunlik streak
            </p>
            <ul className="mt-2 flex justify-between gap-1 sm:mt-3 sm:justify-start sm:gap-2" aria-label="Oxirgi 7 kun">
              {week.map((day, i) => (
                <li key={i} className="flex flex-col items-center gap-1">
                  <span
                    className={`flex h-7 w-7 items-center justify-center rounded-full text-xs sm:h-8 sm:w-8 font-bold transition-colors ${
                      day.active
                        ? "bg-gold text-[#2b2200]"
                        : "border border-white/25 text-white/60"
                    } ${day.today ? "ring-2 ring-white/70 ring-offset-2 ring-offset-transparent" : ""}`}
                    aria-label={`${day.label}: ${day.active ? "mashq qilindi" : "mashq yo'q"}`}
                  >
                    {day.active ? "✓" : ""}
                  </span>
                  <span className="text-[10px] text-white/70 sm:text-[11px]">{day.label}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </section>
  );
}
