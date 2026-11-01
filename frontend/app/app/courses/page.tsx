"use client";

import { useLanguage } from "@/components/providers/LanguageProvider";
import { PageHeader } from "@/components/ui/PageHeader";
import { CourseCardGrid } from "@/features/catalog/CourseCardGrid";
import { catalogApi } from "@/lib/catalogApi";
import { useAsync } from "@/lib/hooks/useAsync";

export default function CoursesPage() {
  const { t } = useLanguage();
  const courses = useAsync(() => catalogApi.courses({ limit: 60 }), []);

  return (
    <div>
      <PageHeader icon="GraduationCap" title={t("course.title")} description={t("course.published")} />
      <CourseCardGrid courses={courses.data ?? []} loading={courses.loading} />
    </div>
  );
}
