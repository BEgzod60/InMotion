"use client";

import { Check, Lock } from "lucide-react";
import { Icon } from "@/components/ui/Icon";
import { Reveal } from "@/components/ui/Reveal";
import { Skeleton } from "@/components/ui/Skeleton";
import { achievementsFor } from "@/lib/progress";
import type { DashboardStats } from "@/types/catalog";

const GRADIENTS = [
  "from-[#0165FE] to-[#6D4AEC]",
  "from-[#0E9F6E] to-[#22D3EE]",
  "from-[#F5B731] to-[#F97316]",
  "from-[#E0398B] to-[#8B5CF6]",
  "from-[#22D3EE] to-[#0165FE]",
  "from-[#F97316] to-[#E0398B]",
];

/** Badges: coloured once earned, greyed with a progress bar until then. */
export function Achievements({ stats, loading }: { stats: DashboardStats | null; loading: boolean }) {
  if (loading) {
    return (
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 6 }).map((_, i) => (
          <Skeleton key={i} className="h-[104px] w-full rounded-2xl" />
        ))}
      </div>
    );
  }

  const items = achievementsFor(stats);
  const earned = items.filter((a) => a.value >= a.goal).length;

  return (
    <div>
      <p className="mb-3 text-sm text-muted sm:mb-5 sm:text-base">
        <strong className="font-bold text-ink">{earned}</strong> / {items.length} ta yutuq ochildi
      </p>
      <div className="rail grid gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3">
        {items.map((item, index) => {
          const done = item.value >= item.goal;
          const percent = Math.min(100, (item.value / item.goal) * 100);
          return (
            <Reveal key={item.key} delay={(index % 3) * 80}>
              <div
                className={`card flex items-center gap-3 p-3 transition-all sm:gap-4 sm:p-5 duration-300 ${
                  done ? "hover:-translate-y-1 hover:shadow-card" : ""
                }`}
              >
                <span
                  className={`relative flex h-11 w-11 shrink-0 sm:h-14 sm:w-14 items-center justify-center rounded-2xl text-white ${
                    done
                      ? `bg-gradient-to-br ${GRADIENTS[index % GRADIENTS.length]} shadow-[0_8px_24px_-8px_rgb(var(--primary)/0.7)]`
                      : "bg-card-hover text-muted"
                  }`}
                >
                  <Icon name={item.icon} className="h-5 w-5 sm:h-7 sm:w-7" />
                  <span
                    className={`absolute -bottom-1.5 -right-1.5 flex h-6 w-6 items-center justify-center rounded-full border-2 border-card ${
                      done ? "bg-[#0E9F6E] text-white" : "bg-line text-muted"
                    }`}
                  >
                    {done ? <Check className="h-3.5 w-3.5" aria-hidden /> : <Lock className="h-3 w-3" aria-hidden />}
                  </span>
                </span>

                <div className="min-w-0 flex-1">
                  <p className={`text-base font-bold sm:text-lg ${done ? "text-ink" : "text-muted"}`}>{item.title}</p>
                  <p className="text-sm text-muted">{item.hint}</p>
                  {!done && (
                    <div className="mt-2 flex items-center gap-2">
                      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-line">
                        <div className="h-full rounded-full bg-primary" style={{ width: `${percent}%` }} />
                      </div>
                      <span className="text-xs font-semibold tabular-nums text-muted">
                        {Math.min(item.value, item.goal)}/{item.goal}
                      </span>
                    </div>
                  )}
                </div>
              </div>
            </Reveal>
          );
        })}
      </div>
    </div>
  );
}
