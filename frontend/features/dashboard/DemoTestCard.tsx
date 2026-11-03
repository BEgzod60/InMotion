"use client";

import Image from "next/image";
import Link from "next/link";
import { ArrowRight, Clock, Gift, ListChecks, RotateCcw } from "lucide-react";
import { Reveal } from "@/components/ui/Reveal";
import { catalogApi } from "@/lib/catalogApi";
import { useAsync } from "@/lib/hooks/useAsync";
import { useStartExam } from "@/lib/hooks/useStartExam";
import type { AttemptListItem } from "@/lib/studentApi";

/**
 * The free demo test, offered to every account on the dashboard: no
 * subscription needed. It adapts to what this user already did with it:
 * start, resume the running attempt, or look at the result (and retry).
 */
export function DemoTestCard({ attempts }: { attempts: AttemptListItem[] }) {
  const demo = useAsync(() => catalogApi.demoTest(), []);
  const { start, starting, error } = useStartExam();
  const test = demo.data;
  if (!test) return null; // no demo seeded (or still loading): show nothing rather than a hole

  const mine = attempts.filter((a) => a.test_id === test.id);
  const running = mine.find((a) => a.status !== "completed");
  const done = mine.find((a) => a.status === "completed");
  const busy = starting === test.id;

  return (
    <Reveal className="block">
      <section
        aria-label="Demo test"
        className="relative isolate overflow-hidden rounded-3xl border border-primary/25 bg-gradient-to-r from-primary-tint via-card to-card p-5 pr-28 shadow-card sm:p-7 sm:pr-56"
      >
        <div aria-hidden className="absolute -left-10 -top-14 -z-10 h-44 w-44 rounded-full bg-primary/15 blur-3xl" />

        <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 px-3 py-1 text-xs font-extrabold uppercase tracking-[0.14em] text-emerald-600 dark:text-emerald-400">
          <Gift className="h-3.5 w-3.5" aria-hidden /> Bepul demo
        </span>
        <h2 className="mt-3 text-xl font-extrabold tracking-tight text-ink sm:text-3xl">
          {done ? "Demo testni qayta sinab ko'ring" : "Demo testni sinab ko'ring"}
        </h2>
        <p className="mt-1.5 max-w-lg text-sm text-muted sm:text-base">
          Haqiqiy test oqimi: adaptiv modullar, taymer va tahlil. Obunasiz, har bir akkaunt uchun bepul.
        </p>

        <p className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-sm font-medium text-ink">
          <span className="flex items-center gap-1.5"><ListChecks className="h-4 w-4 text-primary" aria-hidden /> {test.question_count} ta savol</span>
          <span className="flex items-center gap-1.5"><Clock className="h-4 w-4 text-primary" aria-hidden /> ~{test.minutes} daqiqa</span>
        </p>

        <div className="mt-5 flex flex-wrap items-center gap-3">
          {running ? (
            <Link href={`/exam/${running.id}`} className="btn-primary focusable h-11 px-5">
              Davom ettirish <ArrowRight className="h-4 w-4" aria-hidden />
            </Link>
          ) : (
            <button type="button" className="btn-primary focusable h-11 px-5" disabled={busy} onClick={() => start(test.id)}>
              {busy ? "Ochilmoqda…" : done ? <><RotateCcw className="h-4 w-4" aria-hidden /> Qayta ishlash</> : <>Demo testni boshlash <ArrowRight className="h-4 w-4" aria-hidden /></>}
            </button>
          )}
          {done && !running && (
            <Link href={`/result/${done.id}`} className="btn-ghost focusable h-11 px-5">Natijani ko&apos;rish</Link>
          )}
        </div>
        {error && <p role="alert" className="mt-3 text-sm text-red-500">{error}</p>}

        <Image
          src="/images/u-mascot.png"
          alt=""
          aria-hidden
          width={410}
          height={380}
          className="animate-float pointer-events-none absolute bottom-2 right-3 h-auto w-[104px] drop-shadow-lg sm:right-8 sm:w-[190px]"
        />
      </section>
    </Reveal>
  );
}
