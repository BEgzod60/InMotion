"use client";

import { Suspense, useCallback, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Search } from "lucide-react";
import { PageHeader } from "@/components/ui/PageHeader";
import { SectionHeader } from "@/components/ui/SectionHeader";
import { AuthModal } from "@/features/auth/AuthModal";
import { CourseCardGrid } from "@/features/catalog/CourseCardGrid";
import { ExamCardGrid } from "@/features/catalog/ExamCardGrid";
import { SiteFooter } from "@/features/landing/SiteFooter";
import { SiteHeader } from "@/features/landing/SiteHeader";
import { catalogApi } from "@/lib/catalogApi";
import { useAsync } from "@/lib/hooks/useAsync";

/**
 * Public search. It lives outside /app on purpose: the /app layout bounces
 * signed-out visitors to the sign-in modal, but the catalog endpoints are
 * public, so there is no reason to make anyone log in just to look around.
 */
function SearchResults() {
  const router = useRouter();
  const urlTerm = (useSearchParams().get("q") ?? "").trim();
  const [draft, setDraft] = useState(urlTerm);
  const term = urlTerm.toLowerCase();

  // The catalog is small enough to filter client-side.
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
      <form
        role="search"
        onSubmit={(e) => {
          e.preventDefault();
          router.replace(`/search?q=${encodeURIComponent(draft.trim())}`);
        }}
        className="relative"
      >
        <Search className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-muted" />
        <input
          type="search"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="Imtihon yoki kurs qidiring…"
          autoFocus
          className="focusable h-14 w-full rounded-2xl border border-line bg-card pl-12 pr-4 text-base text-ink shadow-card placeholder:text-muted"
        />
      </form>

      <PageHeader
        icon="Library"
        title="Qidiruv"
        description={term ? `"${urlTerm}" bo'yicha natijalar` : "Barcha imtihon va kurslar."}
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

export default function PublicSearchPage() {
  const [authOpen, setAuthOpen] = useState(false);
  const openAuth = useCallback(() => setAuthOpen(true), []);

  return (
    <div className="flex min-h-screen flex-col bg-bg">
      <SiteHeader onSignIn={openAuth} />
      <main className="mx-auto w-full max-w-[1320px] flex-1 px-4 py-8 sm:px-6">
        <Suspense fallback={<div className="skeleton h-64 w-full rounded-3xl" />}>
          <SearchResults />
        </Suspense>
      </main>
      <SiteFooter onSignIn={openAuth} />
      <AuthModal open={authOpen} onClose={() => setAuthOpen(false)} next="/app" initialError={null} />
    </div>
  );
}
