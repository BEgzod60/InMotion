"use client";

import { useParams } from "next/navigation";
import { SectionHeader } from "@/components/ui/SectionHeader";
import { CourseCardGrid } from "@/features/catalog/CourseCardGrid";
import { ExamCardGrid } from "@/features/catalog/ExamCardGrid";
import { DirectionHero } from "@/features/direction/DirectionHero";
import { ExamFormat } from "@/features/direction/ExamFormat";
import { LanguagePicker } from "@/features/direction/LanguagePicker";
import { OlympiadView } from "@/features/olympiad/OlympiadView";
import { SubjectPicker } from "@/features/direction/SubjectPicker";
import { LoadingScreen } from "@/components/ui/LoadingScreen";
import { EmptyState } from "@/components/ui/EmptyState";
import { catalogApi } from "@/lib/catalogApi";
import { useAsync } from "@/lib/hooks/useAsync";

/**
 * One page per direction, shaped by what the backend says it contains:
 * subjects to pick from (Milliy sertifikat), languages to pick from
 * (Tillar), a published exam format (IELTS, SAT) — plus its exams and
 * courses. A direction with none of the first three just shows the last two.
 */
export default function CategoryPage() {
  const slug = String(useParams().slug ?? "");
  const category = useAsync(() => catalogApi.category(slug), [slug]);
  const exams = useAsync(() => catalogApi.exams({ category: slug, limit: 60 }), [slug]);
  const courses = useAsync(() => catalogApi.courses({ category: slug, limit: 60 }), [slug]);

  if (category.loading) return <LoadingScreen fullscreen={false} />;

  const detail = category.data;
  if (!detail) {
    return (
      <EmptyState
        icon="Library"
        title="Yo'nalish topilmadi"
        description="Bu yo'nalish mavjud emas yoki o'chirilgan."
      />
    );
  }

  // An accented direction (Olimpiadalar) is a ranking page, not an exam list.
  if (detail.accent) return <OlympiadView detail={detail} />;

  const examCount = exams.data?.length ?? 0;

  return (
    <div className="flex flex-col gap-12 lg:gap-16">
      <DirectionHero
        icon={detail.icon}
        title={detail.name}
        description={detail.description}
        accent={detail.accent}
        parent={detail.parent_slug ? { slug: detail.parent_slug, name: detail.parent_name ?? "" } : null}
      >
        {!exams.loading && (
          <div className="flex flex-wrap gap-2 text-sm text-white">
            <span className="rounded-full border border-white/20 bg-white/10 px-3.5 py-1.5 backdrop-blur">
              {examCount} ta test
            </span>
            {(courses.data?.length ?? 0) > 0 && (
              <span className="rounded-full border border-white/20 bg-white/10 px-3.5 py-1.5 backdrop-blur">
                {courses.data?.length} ta kurs
              </span>
            )}
          </div>
        )}
      </DirectionHero>

      {detail.children.length > 0 && (
        <section>
          <SectionHeader icon="Library" title="Fanni tanlang" />
          <SubjectPicker subjects={detail.children} />
        </section>
      )}

      {detail.languages.length > 0 && (
        <section>
          <SectionHeader icon="Languages" title="Tilni tanlang" />
          <LanguagePicker languages={detail.languages} />
        </section>
      )}

      {detail.parts.length > 0 && (
        <section>
          <SectionHeader icon="Target" title="Imtihon formati" />
          <ExamFormat parts={detail.parts} categorySlug={detail.slug} examsAnchor="imtihonlar" />
        </section>
      )}

      <section id="imtihonlar" className="scroll-mt-24">
        <SectionHeader icon="ClipboardList" title="Imtihonlar" />
        <ExamCardGrid
          exams={exams.data ?? []}
          loading={exams.loading}
          emptyTitle="Hozircha test yo'q"
          emptyDescription="Bu yo'nalishdagi testlar tez orada qo'shiladi."
        />
      </section>

      <section>
        <SectionHeader icon="GraduationCap" title="Kurslar" />
        <CourseCardGrid courses={courses.data ?? []} loading={courses.loading} />
      </section>
    </div>
  );
}
