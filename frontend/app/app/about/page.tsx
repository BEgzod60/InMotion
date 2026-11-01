"use client";

import { useLanguage } from "@/components/providers/LanguageProvider";
import type { MessageKey } from "@/lib/i18n/messages";
import Link from "next/link";
import { PageHeader } from "@/components/ui/PageHeader";

const POINTS: { title: MessageKey; body: MessageKey }[] = [1, 2, 3, 4].map((n) => ({
  title: `about.${n}.t` as MessageKey,
  body: `about.${n}.b` as MessageKey,
}));

export default function AboutPage() {
  const { t } = useLanguage();
  return (
    <div>
      <PageHeader
        icon="Sparkles"
        title={t("about.title")}
        description={t("about.desc")}
      />

      <div className="grid gap-4 md:grid-cols-2">
        {POINTS.map((point) => (
          <article key={point.title} className="card p-6">
            <h2 className="font-semibold text-ink">{t(point.title)}</h2>
            <p className="mt-2 text-sm leading-relaxed text-muted">{t(point.body)}</p>
          </article>
        ))}
      </div>

      <div className="mt-6 flex flex-wrap gap-3">
        <Link href="/app/tests" className="btn-primary focusable">
          {t("about.browse")}
        </Link>
        <Link href="/app/courses" className="btn-ghost focusable">
          {t("about.courses")}
        </Link>
      </div>

      <p className="mt-8 text-xs leading-relaxed text-muted">
        SAT is a registered trademark of College Board, which is not affiliated with, and does not
        endorse, this platform.
      </p>
    </div>
  );
}
