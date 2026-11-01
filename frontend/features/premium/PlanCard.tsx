"use client";

import { useLanguage } from "@/components/providers/LanguageProvider";
import { Check } from "lucide-react";
import { formatPrice, type Plan } from "@/features/premium/plans";

export function PlanCard({ plan, onSelect }: { plan: Plan; onSelect: (plan: Plan) => void }) {
  const { t } = useLanguage();
  const highlighted = plan.is_recommended;

  return (
    <article
      className={`group relative flex h-full flex-col overflow-hidden rounded-3xl border bg-card transition-all duration-300 hover:-translate-y-1.5 ${
        highlighted
          ? "border-primary shadow-[0_18px_60px_-24px_rgb(var(--primary)/0.65)] hover:shadow-[0_22px_70px_-20px_rgb(var(--primary)/0.85)]"
          : "border-line hover:border-primary/40 hover:shadow-card"
      }`}
    >
      {highlighted && (
        <div className="bg-primary py-2 text-center text-sm font-semibold text-on-primary">
          {t("pm.recommended")}
        </div>
      )}

      <div className="flex flex-1 flex-col p-7">
        <div className="flex items-start justify-between gap-3">
          <span className={`text-xs font-bold uppercase tracking-widest ${highlighted ? "text-primary" : "text-muted"}`}>
            {plan.name}
          </span>
          <span className="text-xs text-muted">{t("pm.perMonth", { price: formatPrice(plan.price_per_month) })}</span>
        </div>

        <p className="mt-3 text-4xl font-extrabold tracking-tight text-ink">
          {t("pm.perDay", { price: formatPrice(plan.price_per_day) })}
          <span className="ml-1 text-sm font-medium text-muted">{t("pm.perDayUnit")}</span>
        </p>
        {plan.tagline && <p className="mt-2 text-sm text-muted">{plan.tagline}</p>}

        <hr className="my-6 border-line" />

        <ul className="flex flex-1 flex-col gap-3.5">
          {plan.features.map((feature) => (
            <li key={feature} className="flex items-center gap-3 text-sm font-medium text-ink">
              <Check className="h-4 w-4 shrink-0 text-[#0E9F6E]" aria-hidden />
              {feature}
            </li>
          ))}
        </ul>

        <button
          type="button"
          onClick={() => onSelect(plan)}
          className={`focusable mt-8 h-12 w-full ${highlighted ? "btn-primary" : "btn-ghost"} text-base`}
        >
          {plan.cta_label}
        </button>
      </div>
    </article>
  );
}
