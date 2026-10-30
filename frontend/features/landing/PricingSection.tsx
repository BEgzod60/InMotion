"use client";

import Link from "next/link";
import { EmptyState } from "@/components/ui/EmptyState";
import { Reveal } from "@/components/ui/Reveal";
import { Skeleton } from "@/components/ui/Skeleton";
import { PlanCard } from "@/features/premium/PlanCard";
import type { Plan } from "@/features/premium/plans";
import { useAsync } from "@/lib/hooks/useAsync";
import { plansApi } from "@/lib/planApi";

/**
 * Public pricing block. The plans are the ones an admin manages at
 * /admin/plans (`GET /plans`, active only), so the landing page, the About
 * page and /app/premium always show the same list.
 *
 * `id="narxlar"` is the target of the header's "Narxlar" link.
 */
export function PricingSection({
  onSelect,
  dark = false,
}: {
  onSelect: (plan: Plan) => void;
  /** Forces the dark palette for pages that are always dark (About). */
  dark?: boolean;
}) {
  const plans = useAsync(() => plansApi.list(), []);
  const list = plans.data ?? [];

  return (
    <section
      id="narxlar"
      className={`scroll-mt-20 ${dark ? "force-dark bg-[#050E2B] text-ink" : ""}`}
    >
      <div className="mx-auto mt-16 max-w-[1320px] px-4 sm:px-6">
        <Reveal className="mx-auto max-w-xl text-center">
          <p className="text-sm font-semibold text-primary">Tariflar</p>
          <h2 className="mt-1 text-2xl font-bold tracking-tight text-ink sm:text-[1.75rem]">
            O&apos;zingizga mos tarifni tanlang
          </h2>
          <p className="mt-2 text-sm text-muted">
            Birinchi testlar bepul. Ko&apos;proq imkoniyat kerak bo&apos;lsa, obuna oling.
          </p>
        </Reveal>

        <div className="mt-8">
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
                    ? "mx-auto max-w-4xl md:grid-cols-2"
                    : "md:grid-cols-2 lg:grid-cols-3"
              }`}
            >
              {list.map((plan, index) => (
                <Reveal key={plan.id} delay={index * 100}>
                  <PlanCard plan={plan} onSelect={onSelect} />
                </Reveal>
              ))}
            </div>
          )}

          <p className="mt-6 text-center text-sm text-muted">
            Batafsil ma&apos;lumot kerakmi?{" "}
            <Link href="/#faq" className="font-semibold text-primary hover:underline">
              Savol-javob
            </Link>
          </p>
        </div>
      </div>
    </section>
  );
}
