"use client";

import { useState } from "react";
import { Info, X } from "lucide-react";
import { Reveal } from "@/components/ui/Reveal";
import { PlanCard } from "@/features/premium/PlanCard";
import type { Plan } from "@/features/premium/plans";
import { EmptyState } from "@/components/ui/EmptyState";
import { Skeleton } from "@/components/ui/Skeleton";
import { useAsync } from "@/lib/hooks/useAsync";
import { plansApi } from "@/lib/planApi";

/**
 * Subscription page. Payments are not connected yet, so every button opens
 * an honest "coming soon" notice instead of pretending to charge anything.
 * The current plan is always "Bepul" and the balance 0 for the same reason:
 * there is no billing or balance data to read.
 */
export default function PremiumPage() {
  const [notice, setNotice] = useState<string | null>(null);
  const plans = useAsync(() => plansApi.list(), []);
  const list = plans.data ?? [];

  const announce = (what: string) =>
    setNotice(`${what} uchun to'lov tizimi hozircha ulanmagan. Ishga tushganda sizga xabar beramiz.`);

  return (
    <div className="mx-auto flex max-w-[1320px] flex-col gap-6 sm:gap-10">
      {notice && (
        <div
          role="status"
          className="flex animate-fade-up items-start gap-3 rounded-2xl border border-primary/40 bg-primary-tint px-5 py-4 text-sm text-ink"
        >
          <Info className="mt-0.5 h-5 w-5 shrink-0 text-primary" aria-hidden />
          <p className="flex-1">
            {notice}{" "}
            <a
              href="https://t.me/UPscoree_bot"
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold text-primary underline-offset-2 hover:underline"
            >
              @UPscoree_bot
            </a>
          </p>
          <button
            type="button"
            onClick={() => setNotice(null)}
            aria-label="Yopish"
            className="focusable rounded-lg p-1 text-muted hover:text-ink"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      <Reveal>
        <section className="card p-4 sm:p-7">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h1 className="text-2xl font-extrabold tracking-tight text-ink">Bepul</h1>
              <p className="mt-2 max-w-xs text-sm leading-relaxed text-muted">
                Birinchi testlar bepul, natija birozdan keyin chiqadi.
              </p>
            </div>
            <div className="text-right">
              <p className="text-xs text-muted">Balans</p>
              <p className="text-3xl font-extrabold text-ink">
                0 <span className="text-sm font-medium text-muted">so&apos;m</span>
              </p>
            </div>
          </div>

          <hr className="my-4 border-line sm:my-5" />

          <div className="grid gap-3 sm:grid-cols-2">
            <a href="#tariflar" className="btn-primary focusable h-11 text-base sm:h-12">
              Obuna olish
            </a>
            <button
              type="button"
              onClick={() => announce("Balansni to'ldirish")}
              className="btn-ghost focusable h-11 text-base sm:h-12"
            >
              Balansni to&apos;ldirish
            </button>
          </div>
        </section>
      </Reveal>

      <section id="tariflar" className="scroll-mt-24">
        {plans.loading ? (
          <div className="grid gap-6 md:grid-cols-2">
            <Skeleton className="h-[460px] w-full rounded-3xl" />
            <Skeleton className="h-[460px] w-full rounded-3xl" />
          </div>
        ) : list.length === 0 ? (
          <EmptyState
            icon="Crown"
            title="Tariflar tez orada"
            description="Obuna tariflari hali e'lon qilinmagan."
          />
        ) : (
          // One plan sits centred at card width; more fan out into columns.
          <div
            className={`grid gap-6 ${
              list.length === 1
                ? "mx-auto max-w-md"
                : list.length === 2
                  ? "md:grid-cols-2"
                  : "md:grid-cols-2 lg:grid-cols-3"
            }`}
          >
            {list.map((plan, index) => (
              <Reveal key={plan.id} delay={index * 100}>
                <PlanCard plan={plan} onSelect={(p: Plan) => announce(`${p.name} obuna`)} />
              </Reveal>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
