"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowRight, Clock, ListChecks } from "lucide-react";
import { EmptyState } from "@/components/ui/EmptyState";
import { Icon } from "@/components/ui/Icon";
import { Reveal } from "@/components/ui/Reveal";
import { SectionHeader } from "@/components/ui/SectionHeader";
import { Skeleton } from "@/components/ui/Skeleton";
import { ExamCardGrid } from "@/features/catalog/ExamCardGrid";
import { DirectionHero } from "@/features/direction/DirectionHero";
import { catalogApi } from "@/lib/catalogApi";
import { useAsync } from "@/lib/hooks/useAsync";

/** One section of an exam (e.g. SAT -> Mathematics), on its own page. */
export default function ExamPartPage() {
  const params = useParams();
  const slug = String(params.slug ?? "");
  const partSlug = String(params.part ?? "");

  const category = useAsync(() => catalogApi.category(slug), [slug]);
  const exams = useAsync(() => catalogApi.exams({ category: slug, limit: 60 }), [slug]);

  if (category.loading) {
    return (
      <div className="flex flex-col gap-6 lg:gap-12">
        <Skeleton className="h-[170px] w-full rounded-3xl" />
        <Skeleton className="h-[140px] w-full rounded-2xl" />
      </div>
    );
  }

  const detail = category.data;
  const part = detail?.parts.find((p) => p.slug === partSlug);
  if (!detail || !part) {
    return (
      <EmptyState
        icon="Library"
        title="Bo'lim topilmadi"
        description="Bu bo'lim mavjud emas yoki o'chirilgan."
      />
    );
  }

  const siblings = detail.parts.filter((p) => p.id !== part.id);
  const facts = [
    part.duration_minutes ? { icon: Clock, label: "Davomiyligi", value: `${part.duration_minutes} daqiqa` } : null,
    part.detail ? { icon: ListChecks, label: "Hajmi", value: part.detail } : null,
  ].filter((f): f is { icon: typeof Clock; label: string; value: string } => f !== null);

  return (
    <div className="flex flex-col gap-6 lg:gap-16">
      <DirectionHero
        icon={part.icon}
        title={`${detail.name} · ${part.title}`}
        description={part.summary}
        parent={{ slug: detail.slug, name: detail.name }}
      />

      {facts.length > 0 && (
        <section className="grid gap-4 sm:grid-cols-2">
          {facts.map(({ icon: IconComponent, label, value }, index) => (
            <Reveal key={label} delay={index * 80}>
              <div className="card flex items-center gap-4 p-5">
                <span className="tint-blue flex h-12 w-12 items-center justify-center rounded-2xl">
                  <IconComponent className="h-6 w-6" aria-hidden />
                </span>
                <div>
                  <p className="text-sm text-muted">{label}</p>
                  <p className="text-xl font-bold text-ink">{value}</p>
                </div>
              </div>
            </Reveal>
          ))}
        </section>
      )}

      <section>
        <SectionHeader icon="ClipboardList" title="Testlar" />
        <ExamCardGrid
          exams={exams.data ?? []}
          loading={exams.loading}
          emptyTitle="Hozircha test yo'q"
          emptyDescription="Bu bo'limdagi testlar tez orada qo'shiladi."
        />
      </section>

      {siblings.length > 0 && (
        <section>
          <SectionHeader icon="Library" title={`${detail.name} bo'limlari`} />
          <div className="flex flex-wrap gap-3">
            {siblings.map((sibling) => (
              <Link
                key={sibling.id}
                href={`/app/category/${detail.slug}/${sibling.slug}`}
                className="card-interactive focusable group flex items-center gap-3 px-4 py-3"
              >
                <span className="tint-violet flex h-9 w-9 items-center justify-center rounded-xl">
                  <Icon name={sibling.icon} className="h-[18px] w-[18px]" />
                </span>
                <span className="font-semibold text-ink">{sibling.title}</span>
                <ArrowRight className="h-4 w-4 text-muted transition-transform group-hover:translate-x-1 group-hover:text-primary" />
              </Link>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
