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

      <div className="max-w-3xl px-6 py-12 sm:px-10 sm:py-14">
        <h1 className="animate-rise-in text-4xl font-extrabold tracking-tight text-white sm:text-5xl">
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
