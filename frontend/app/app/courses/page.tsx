"use client";

import { PageHeader } from "@/components/ui/PageHeader";
import { CourseCardGrid } from "@/features/catalog/CourseCardGrid";
import { catalogApi } from "@/lib/catalogApi";
import { useAsync } from "@/lib/hooks/useAsync";

export default function CoursesPage() {
  const courses = useAsync(() => catalogApi.courses({ limit: 60 }), []);

  return (
    <div>
      <PageHeader icon="GraduationCap" title="Kurslar" description="Nashr qilingan kurslar." />
      <CourseCardGrid courses={courses.data ?? []} loading={courses.loading} />
    </div>
  );
}
