"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { PageHeader } from "@/components/ui/PageHeader";
import { SectionHeader } from "@/components/ui/SectionHeader";
import { ExamCardGrid } from "@/features/catalog/ExamCardGrid";
import { CourseCardGrid } from "@/features/catalog/CourseCardGrid";
import { catalogApi } from "@/lib/catalogApi";
import { useAsync } from "@/lib/hooks/useAsync";

function SearchResults() {
  const term = (useSearchParams().get("q") ?? "").trim().toLowerCase();

  // The catalog is small enough to filter client-side; a dedicated search
  // endpoint is the next step once the question bank is public.
  const exams = useAsync(() => catalogApi.exams({ limit: 100 }), []);
  const courses = useAsync(() => catalogApi.courses({ limit: 100 }), []);

  const matchedExams = (exams.data ?? []).filter((exam) =>
    `${exam.name} ${exam.description ?? ""} ${exam.category_name ?? ""}`.toLowerCase().includes(term)
  );
  const matchedCourses = (courses.data ?? []).filter((course) =>
    `${course.title} ${course.description ?? ""} ${course.category_name ?? ""}`
      .toLowerCase()
      .includes(term)
  );

  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        icon="Library"
        title="Qidiruv"
        description={term ? `"${term}" bo'yicha natijalar` : "Qidiruv so'zini kiriting."}
      />

      <section>
        <SectionHeader icon="ClipboardList" title={`Imtihonlar (${matchedExams.length})`} />
        <ExamCardGrid
          exams={matchedExams}
          loading={exams.loading}
          emptyTitle="Mos test topilmadi"
          emptyDescription="Boshqa so'z bilan qidirib ko'ring."
        />
      </section>

      <section>
        <SectionHeader icon="GraduationCap" title={`Kurslar (${matchedCourses.length})`} />
        <CourseCardGrid courses={matchedCourses} loading={courses.loading} />
      </section>
    </div>
  );
}

export default function SearchPage() {
  return (
    <Suspense fallback={<div className="skeleton h-64 w-full rounded-3xl" />}>
      <SearchResults />
    </Suspense>
  );
}
