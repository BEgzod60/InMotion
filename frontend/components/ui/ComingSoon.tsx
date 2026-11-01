"use client";

import { useLanguage } from "@/components/providers/LanguageProvider";
import Link from "next/link";
import { PageHeader } from "@/components/ui/PageHeader";

/**
 * Placeholder for a surface whose backend endpoints do not exist yet. It
 * says so plainly instead of showing invented data — the dashboard never
 * renders fake numbers.
 */
export function ComingSoon({
  icon,
  title,
  description,
  missing,
}: {
  icon: string;
  title: string;
  description: string;
  missing: string;
}) {
  const { t } = useLanguage();
  return (
    <div>
      <PageHeader icon={icon} title={title} description={description} />
      <div className="card flex flex-col items-start gap-3 p-6">
        <span className="chip text-gold">{t("soon.chip")}</span>
        <p className="text-sm leading-relaxed text-muted">{missing}</p>
        <Link href="/app" className="btn-ghost focusable mt-2">
          {t("soon.home")}
        </Link>
      </div>
    </div>
  );
}
