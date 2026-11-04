"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { AlertCircle, ArrowRight, BarChart3, CheckCircle2, ClipboardList, FolderKanban, Users } from "lucide-react";
import { useCenter } from "@/components/education/CenterContext";
import { CenterLogo, ErrorBox, ROLE_KEY, StatCard, stagger } from "@/components/education/ui";
import { useLanguage } from "@/components/providers/LanguageProvider";
import type { MessageKey } from "@/lib/i18n/messages";
import { useAsync } from "@/lib/hooks/useAsync";
import { eduApi } from "@/lib/educationApi";

const QUICK: { slug: string; label: MessageKey; hint: MessageKey }[] = [
  { slug: "tests/new", label: "edu.db.quickTest", hint: "edu.db.quickTestHint" },
  { slug: "exams", label: "edu.db.quickExam", hint: "edu.db.quickExamHint" },
  { slug: "students", label: "edu.db.quickInvite", hint: "edu.db.quickInviteHint" },
  { slug: "analytics", label: "edu.db.quickAnalytics", hint: "edu.db.quickAnalyticsHint" },
];

export default function Dashboard() {
  const { centerId } = useParams<{ centerId: string }>();
  const { t } = useLanguage();
  const center = useCenter();
  const { data, loading, error } = useAsync(() => eduApi.dashboard(centerId), [centerId]);

  return (
    <div>
      <section className="edu-hero edu-rise mb-6 flex flex-wrap items-center gap-4 rounded-3xl p-6 text-white sm:p-8">
        <CenterLogo src={center.logo_url} name={center.name} size={64} />
        <div className="relative z-10 min-w-0">
          <p className="text-sm text-white/70">{t(ROLE_KEY[center.my_role])}</p>
          <h1 className="truncate text-2xl font-extrabold tracking-tight sm:text-3xl">{center.name}</h1>
          {center.description && <p className="mt-1 line-clamp-2 max-w-xl text-sm text-white/75">{center.description}</p>}
        </div>
      </section>
      <ErrorBox message={error} />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {loading && !data
          ? Array.from({ length: 6 }).map((_, i) => <div key={i} className="skeleton h-28" />)
          : data && (
              <>
                <StatCard index={0} icon={Users} label={t("edu.db.students")} value={data.total_students} />
                <StatCard index={1} icon={FolderKanban} tone="violet" label={t("edu.db.groups")} value={data.active_groups} />
                <StatCard index={2} icon={ClipboardList} tone="amber" label={t("edu.db.tests")} value={data.total_tests} hint={t("edu.db.testsHint")} />
                <StatCard index={3} icon={CheckCircle2} tone="green" label={t("edu.db.completed")} value={data.completed_exams} />
                <StatCard index={4} icon={BarChart3} label={t("edu.db.avg")} value={data.average_percentage} suffix="%" />
                <StatCard index={5} icon={AlertCircle} tone="pink" label={t("edu.db.nonPart")} value={data.non_participants} hint={t("edu.db.nonPartHint")} />
              </>
            )}
      </div>

      <h2 className="mb-3 mt-8 text-lg font-bold text-ink">{t("edu.db.quick")}</h2>
      <div className="grid gap-3 sm:grid-cols-2">
        {QUICK.map((q, i) => (
          <Link key={q.slug} href={`/education/manage/${centerId}/${q.slug}`} className="card edu-rise edu-lift focusable group flex items-center justify-between gap-3 p-4" style={stagger(i + 6)}>
            <span><span className="block font-semibold text-ink">{t(q.label)}</span><span className="text-sm text-muted">{t(q.hint)}</span></span>
            <ArrowRight className="h-5 w-5 shrink-0 text-primary transition-transform group-hover:translate-x-1" />
          </Link>
        ))}
      </div>
    </div>
  );
}
