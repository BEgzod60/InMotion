"use client";

import { useLanguage } from "@/components/providers/LanguageProvider";
import { useParams } from "next/navigation";
import { SectionHeader } from "@/components/ui/SectionHeader";
import { ExamList } from "@/features/catalog/ExamList";
import { TestsHeader } from "@/features/direction/TestsHeader";
import { DirectionHero } from "@/features/direction/DirectionHero";
import { LanguagePicker } from "@/features/direction/LanguagePicker";
import { OlympiadView } from "@/features/olympiad/OlympiadView";
import { SubjectPicker } from "@/features/direction/SubjectPicker";
import { LoadingScreen } from "@/components/ui/LoadingScreen";
import { EmptyState } from "@/components/ui/EmptyState";
import { catalogApi } from "@/lib/catalogApi";
import { useAsync } from "@/lib/hooks/useAsync";

/**
 * One page per direction, kept as plain as possible:
 *  - a direction with subjects (Milliy sertifikat) or languages (Tillar) only
 *    shows that picker; the tests live on the page of the chosen subject;
 *  - any other direction shows nothing but its tests, one row each.
 * The hero image stays; there are no exam-format blocks and no courses.
 */
export default function CategoryPage() {
  const { t, tx } = useLanguage();
  const slug = String(useParams().slug ?? "");
  const category = useAsync(() => catalogApi.category(slug), [slug]);
  const exams = useAsync(() => catalogApi.exams({ category: slug, limit: 60 }), [slug]);

  if (category.loading) return <LoadingScreen fullscreen={false} />;

  const detail = category.data;
  if (!detail) {
    return (
      <EmptyState
        icon="Library"
        title={t("cat.notFound")}
        description={t("cat.notFoundHint")}
      />
    );
  }

  // An accented direction (Olimpiadalar) is a ranking page, not an exam list.
  if (detail.accent) return <OlympiadView detail={detail} />;

  const hasSubjects = detail.children.length > 0;
  const hasLanguages = detail.languages.length > 0;

  // A direction that is just tests: compact header and the numbered list.
  if (!hasSubjects && !hasLanguages) {
    return (
      <div className="mx-auto flex w-full max-w-[1000px] flex-col gap-6">
        <TestsHeader
          icon={detail.icon}
          title={tx(detail.name)}
          topics={tx(detail.description)}
          backHref={detail.parent_slug ? `/app/category/${detail.parent_slug}` : "/app"}
        />
        <ExamList title={tx(detail.name)} exams={exams.data ?? []} loading={exams.loading} />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6 lg:gap-10">
      <DirectionHero
        icon={detail.icon}
        title={tx(detail.name)}
        description={tx(detail.description)}
        parent={detail.parent_slug ? { slug: detail.parent_slug, name: tx(detail.parent_name) } : null}
      />

      {hasSubjects && (
        <section>
          <SectionHeader icon="Library" title={t("pick.subject")} />
          <SubjectPicker subjects={detail.children} />
        </section>
      )}

      {hasLanguages && (
        <section>
          <SectionHeader icon="Languages" title={t("pick.language")} />
          <LanguagePicker languages={detail.languages} />
        </section>
      )}
    </div>
  );
}
