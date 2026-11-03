"use client";

import { useLanguage } from "@/components/providers/LanguageProvider";
import { useState } from "react";
import { Reveal } from "@/components/ui/Reveal";
import { PlanCard } from "@/features/premium/PlanCard";
import type { Plan } from "@/features/premium/plans";
import { EmptyState } from "@/components/ui/EmptyState";
import { Skeleton } from "@/components/ui/Skeleton";
import { useAsync } from "@/lib/hooks/useAsync";
import { plansApi } from "@/lib/planApi";
import { PayModal } from "@/features/premium/PayModal";
import { PaymentBanner } from "@/features/premium/PaymentBanner";
import { useCurrentUser } from "@/lib/hooks/useCurrentUser";
import { subscriptionOf } from "@/lib/subscription";
import Link from "next/link";

/**
 * Subscription page. Picking a plan opens the Payme / Click chooser; the
 * provider's checkout takes over and returns the user to /app/payments.
 */
export default function PremiumPage() {
  const { t } = useLanguage();
  const [selected, setSelected] = useState<Plan | null>(null);
  const user = useCurrentUser();
  const current = subscriptionOf(user);
  const plans = useAsync(() => plansApi.list(), []);
  const list = plans.data ?? [];

  return (
    <div className="mx-auto flex max-w-[1320px] flex-col gap-6 sm:gap-10">
      <PaymentBanner />

      <Reveal>
        <section className="card p-4 sm:p-7">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h1 className="text-2xl font-extrabold tracking-tight text-ink">{current.key === "free" ? t("plan.free") : current.label}</h1>
              <p className="mt-2 max-w-xs text-sm leading-relaxed text-muted">
                {t("pm.firstFree")}
              </p>
            </div>
            <div className="text-right">
              {user?.plan_expires_at && current.key !== "free" ? (
                <>
                  <p className="text-xs text-muted">Amal qiladi</p>
                  <p className="text-xl font-extrabold text-ink">{new Date(user.plan_expires_at).toLocaleDateString("ru-RU")} gacha</p>
                </>
              ) : (
                <p className="text-sm text-muted">Obuna yo&apos;q</p>
              )}
            </div>
          </div>

          <hr className="my-4 border-line sm:my-5" />

          <div className="grid gap-3 sm:grid-cols-2">
            <a href="#tariflar" className="btn-primary focusable h-11 text-base sm:h-12">
              {t("pm.getPlan")}
            </a>
            <Link href="/app/payments" className="btn-ghost focusable h-11 text-base sm:h-12">
              To&apos;lovlar tarixi
            </Link>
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
            title={t("pm.soon")}
            description={t("pm.soonHint")}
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
                <PlanCard plan={plan} onSelect={setSelected} />
              </Reveal>
            ))}
          </div>
        )}
      </section>
      {selected && <PayModal plan={selected} onClose={() => setSelected(null)} />}
    </div>
  );
}
