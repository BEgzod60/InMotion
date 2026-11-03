"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { AlertCircle, ArrowRight, BarChart3, CheckCircle2, ClipboardList, FolderKanban, Users } from "lucide-react";
import { useCenter } from "@/components/education/CenterContext";
import { CenterLogo, ErrorBox, ROLE_LABEL, StatCard, stagger } from "@/components/education/ui";
import { useAsync } from "@/lib/hooks/useAsync";
import { eduApi } from "@/lib/educationApi";

const QUICK = [
  { slug: "tests/new", label: "Test yaratish", hint: "Qo'lda, fayldan yoki AI bilan" },
  { slug: "exams", label: "Imtihon e'lon qilish", hint: "Jonli mock imtihon" },
  { slug: "students", label: "O'quvchi taklif qilish", hint: "Qidirish, havola yoki fayl" },
  { slug: "analytics", label: "Analitikani ko'rish", hint: "Guruhlar va mavzular bo'yicha" },
];

export default function Dashboard() {
  const { centerId } = useParams<{ centerId: string }>();
  const center = useCenter();
  const { data, loading, error } = useAsync(() => eduApi.dashboard(centerId), [centerId]);

  return (
    <div>
      <section className="edu-hero edu-rise mb-6 flex flex-wrap items-center gap-4 rounded-3xl p-6 text-white sm:p-8">
        <CenterLogo src={center.logo_url} name={center.name} size={64} />
        <div className="relative z-10 min-w-0">
          <p className="text-sm text-white/70">{ROLE_LABEL[center.my_role]}</p>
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
                <StatCard index={0} icon={Users} label="Jami o'quvchilar" value={data.total_students} />
                <StatCard index={1} icon={FolderKanban} tone="violet" label="Faol guruhlar" value={data.active_groups} />
                <StatCard index={2} icon={ClipboardList} tone="amber" label="Jami testlar" value={data.total_tests} hint="E'lon qilinganlar" />
                <StatCard index={3} icon={CheckCircle2} tone="green" label="Yakunlangan imtihonlar" value={data.completed_exams} />
                <StatCard index={4} icon={BarChart3} label="O'rtacha natija" value={data.average_percentage} suffix="%" />
                <StatCard index={5} icon={AlertCircle} tone="pink" label="Imtihonda qatnashmaganlar" value={data.non_participants} hint="Tayinlangan, lekin boshlanmagan testlar" />
              </>
            )}
      </div>

      <h2 className="mb-3 mt-8 text-lg font-bold text-ink">Tezkor amallar</h2>
      <div className="grid gap-3 sm:grid-cols-2">
        {QUICK.map((q, i) => (
          <Link key={q.slug} href={`/education/manage/${centerId}/${q.slug}`} className="card edu-rise edu-lift focusable group flex items-center justify-between gap-3 p-4" style={stagger(i + 6)}>
            <span><span className="block font-semibold text-ink">{q.label}</span><span className="text-sm text-muted">{q.hint}</span></span>
            <ArrowRight className="h-5 w-5 shrink-0 text-primary transition-transform group-hover:translate-x-1" />
          </Link>
        ))}
      </div>
    </div>
  );
}
