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
      <h1 className="sr-only">Obuna</h1>
      <PaymentBanner />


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
      {/* Current plan: small and below the plans, so the plans come first. */}
      <Reveal>
        <section className="card flex flex-wrap items-center justify-between gap-x-6 gap-y-3 px-4 py-3 sm:px-5">
          <div className="min-w-0">
            <p className="text-xs text-muted">Joriy tarif</p>
            <p className="text-lg font-extrabold leading-tight tracking-tight text-ink">
              {current.key === "free" ? t("plan.free") : current.label}
              <span className="ml-2 text-sm font-medium text-muted">
                {user?.plan_expires_at && current.key !== "free"
                  ? `· ${new Date(user.plan_expires_at).toLocaleDateString("ru-RU")} gacha`
                  : `· ${t("pm.firstFree")}`}
              </span>
            </p>
          </div>
          <Link href="/app/payments" className="btn-ghost focusable h-10 px-4 text-sm">
            To&apos;lovlar tarixi
          </Link>
        </section>
      </Reveal>
      {selected && <PayModal plan={selected} onClose={() => setSelected(null)} />}
    </div>
  );
}
