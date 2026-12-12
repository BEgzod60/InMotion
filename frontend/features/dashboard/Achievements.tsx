"use client";

import { useLanguage } from "@/components/providers/LanguageProvider";
import { Check, Lock, Sparkles } from "lucide-react";
import { Icon } from "@/components/ui/Icon";
import { Reveal } from "@/components/ui/Reveal";
import { Skeleton } from "@/components/ui/Skeleton";
import { achievementsFor } from "@/lib/progress";
import type { DashboardStats } from "@/types/catalog";

const GRADIENTS = [
  "from-[#EC4899] to-[#6D4AEC]",
  "from-[#0E9F6E] to-[#22D3EE]",
  "from-[#F5B731] to-[#F97316]",
  "from-[#E0398B] to-[#8B5CF6]",
  "from-[#22D3EE] to-[#EC4899]",
  "from-[#F97316] to-[#E0398B]",
];

/** Circular progress: how many badges are unlocked. */
function ProgressRing({ earned, total }: { earned: number; total: number }) {
  const radius = 34;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference * (1 - (total ? earned / total : 0));
  return (
    <div className="relative h-20 w-20 shrink-0 sm:h-24 sm:w-24">
      <svg viewBox="0 0 80 80" className="h-full w-full -rotate-90" aria-hidden>
        <circle cx="40" cy="40" r={radius} fill="none" stroke="rgba(255,255,255,0.14)" strokeWidth="7" />
        <circle
          cx="40"
          cy="40"
          r={radius}
          fill="none"
          stroke="#FFD23F"
          strokeWidth="7"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          className="transition-[stroke-dashoffset] duration-1000 ease-out"
          style={{ filter: "drop-shadow(0 0 6px rgba(255,210,63,0.7))" }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center leading-none">
        <span className="text-2xl font-extrabold text-white sm:text-3xl">{earned}</span>
        <span className="mt-0.5 text-[11px] font-semibold text-white/70 sm:text-xs">/ {total}</span>
      </div>
    </div>
  );
}

function headline(
  earned: number,
  total: number,
  t: ReturnType<typeof useLanguage>["t"],
): { title: string; text: string } {
  if (earned === 0) return { title: t("ach.wait.t"), text: t("ach.wait.b") };
  if (earned === total) return { title: t("ach.all.t"), text: t("ach.all.b") };
  return { title: t("ach.some.t", { n: earned }), text: t("ach.some.b", { n: total - earned }) };
}

/**
 * The student's trophy case: a celebratory panel with an unlock counter and
 * badges that glow once earned and stay dim, with a progress bar, until then.
 * Used on both the dashboard and the profile.
 */
export function Achievements({ stats, loading }: { stats: DashboardStats | null; loading: boolean }) {
  const { t } = useLanguage();
  if (loading) {
    return <Skeleton className="h-[340px] w-full rounded-3xl" />;
  }

  const items = achievementsFor(stats);
  const earned = items.filter((a) => a.value >= a.goal).length;
  const { title, text } = headline(earned, items.length, t);

  return (
    <div className="relative isolate overflow-hidden rounded-3xl border border-[#ffd23f]/30 bg-gradient-to-br from-[#12245a] via-[#150A22] to-[#2a1c05] p-4 sm:p-7">
      {/* warm glow + sparkles */}
      <div
        className="absolute inset-0 -z-10 bg-[radial-gradient(520px_240px_at_90%_0%,rgba(255,210,63,0.22)_0%,transparent_70%),radial-gradient(420px_260px_at_0%_100%,rgba(236,72,153,0.3)_0%,transparent_70%)]"
        aria-hidden
      />
      <Sparkles className="absolute right-5 top-5 -z-10 h-8 w-8 animate-wiggle text-[#ffd23f]/40" aria-hidden />

      <div className="flex items-center gap-4 sm:gap-6">
        <ProgressRing earned={earned} total={items.length} />
        <div className="min-w-0">
          <h3 className="text-lg font-extrabold leading-tight text-white sm:text-2xl">{title}</h3>
          <p className="mt-1 text-sm text-white/75 sm:text-base">{text}</p>
        </div>
      </div>

      <div className="mt-5 grid grid-cols-2 gap-2.5 sm:mt-7 sm:gap-4 lg:grid-cols-3">
        {items.map((item, index) => {
          const done = item.value >= item.goal;
          const percent = Math.min(100, (item.value / item.goal) * 100);
          return (
            <Reveal key={item.key} delay={(index % 3) * 80} className="h-full">
              <div
                className={`relative flex h-full flex-col items-center gap-2 rounded-2xl border p-3 text-center transition-all duration-300 sm:gap-3 sm:p-5 ${
                  done
                    ? "border-[#ffd23f]/50 bg-white/10 shadow-[0_0_28px_-6px_rgba(255,210,63,0.55)] hover:-translate-y-1"
                    : "border-white/10 bg-white/[0.04]"
                }`}
              >
                <span
                  className={`relative flex h-14 w-14 items-center justify-center rounded-2xl text-white sm:h-[72px] sm:w-[72px] sm:rounded-3xl ${
                    done
                      ? `bg-gradient-to-br ${GRADIENTS[index % GRADIENTS.length]} animate-float shadow-[0_10px_30px_-8px_rgba(255,210,63,0.8)] ring-2 ring-[#ffd23f]/70`
                      : "bg-white/10 text-white/40"
                  }`}
                >
                  <Icon name={item.icon} className="h-7 w-7 sm:h-9 sm:w-9" />
                  <span
                    className={`absolute -bottom-1.5 -right-1.5 flex h-6 w-6 items-center justify-center rounded-full border-2 border-[#150A22] ${
                      done ? "bg-[#FFD23F] text-[#2a1c05]" : "bg-[#3F2670] text-white/60"
                    }`}
                  >
                    {done ? <Check className="h-3.5 w-3.5" aria-hidden /> : <Lock className="h-3 w-3" aria-hidden />}
                  </span>
                </span>

                <div className="min-w-0">
                  <p className={`text-sm font-bold sm:text-lg ${done ? "text-white" : "text-white/60"}`}>{t(item.title)}</p>
                  <p className="mt-0.5 text-xs text-white/60 sm:text-sm">{t(item.hint)}</p>
                </div>

                {done ? (
                  <span className="mt-auto rounded-full bg-[#ffd23f]/20 px-2.5 py-0.5 text-[11px] font-bold text-[#ffd23f] sm:text-xs">
                    {t("ach.unlocked")}
                  </span>
                ) : (
                  <div className="mt-auto flex w-full items-center gap-2">
                    <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/15">
                      <div className="h-full rounded-full bg-[#F472B6]" style={{ width: `${percent}%` }} />
                    </div>
                    <span className="text-[11px] font-semibold tabular-nums text-white/60 sm:text-xs">
                      {Math.min(item.value, item.goal)}/{item.goal}
                    </span>
                  </div>
                )}
              </div>
            </Reveal>
          );
        })}
      </div>
    </div>
  );
}
