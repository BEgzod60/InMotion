"use client";

import { useLanguage } from "@/components/providers/LanguageProvider";
import { Achievements } from "@/features/dashboard/Achievements";
import { ContinueLearning } from "@/features/dashboard/ContinueLearning";
import { DashboardHero } from "@/features/dashboard/DashboardHero";
import { DashboardStatsStrip } from "@/features/dashboard/DashboardStats";
import { CategoryGrid } from "@/features/catalog/CategoryGrid";
import { OlympiadBanner } from "@/features/catalog/OlympiadBanner";
import { ExamCardGrid } from "@/features/catalog/ExamCardGrid";
import { DemoTestCard } from "@/features/dashboard/DemoTestCard";
import { EducationPromo } from "@/features/education/EducationPromo";
import { SectionHeader } from "@/components/ui/SectionHeader";
import { catalogApi, meApi } from "@/lib/catalogApi";
import { useAsync } from "@/lib/hooks/useAsync";
import { useCurrentUser } from "@/lib/hooks/useCurrentUser";
import { weekActivity } from "@/lib/progress";
import { api, type AttemptListItem } from "@/lib/studentApi";

/**
 * Top to bottom: what to do now and your level/week (hero), where to go
 * next (exam directions), how you are doing (stats), what you left
 * unfinished, your badges, and what to try.
 * Activity charts, reviews and the Telegram card live on the profile page.
 */
export default function DashboardPage() {
  const user = useCurrentUser();
  const { t } = useLanguage();

  const stats = useAsync(() => meApi.stats(), []);
  const continuing = useAsync(() => meApi.continueLearning(), []);
  const attempts = useAsync(() => api<AttemptListItem[]>("/attempts"), []);
  const categories = useAsync(() => catalogApi.categories(), []);
  const exams = useAsync(() => catalogApi.exams({ limit: 6, sort: "popular" }), []);

  return (
    <div className="flex flex-col gap-7 lg:gap-16">
      <DashboardHero
        userName={user?.name}
        stats={stats.data}
        statsLoading={stats.loading}
        resume={continuing.data}
        week={weekActivity(attempts.data ?? [])}
      />

      {/* Pulled up so the card overlaps the bottom of the hero image. */}
      <section className="relative z-10 -mt-14 rounded-3xl border border-line bg-bg p-4 shadow-lift sm:-mt-24 sm:p-6 lg:-mt-40">
        <SectionHeader icon="Library" title={t("dash.directions")} />
        <CategoryGrid
          categories={(categories.data ?? []).filter((c) => !c.accent)}
          loading={categories.loading}
        />
        {/* Accented directions (Olimpiadalar) get a banner of their own. */}
        {(categories.data ?? [])
          .filter((c) => c.accent)
          .map((c) => (
            <div key={c.id} className="mt-4 sm:mt-6">
              <OlympiadBanner category={c} />
            </div>
          ))}
      </section>

      {/* Every account gets the free demo test, subscribed or not. */}
      <DemoTestCard attempts={attempts.data ?? []} />

      {/* Advert: study centers are a section of their own. */}
      <EducationPromo />

      {/* Scores on the left, unfinished tests on the right: no empty half. */}
      <div className="grid gap-7 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:items-stretch lg:gap-8">
        <div className="flex flex-col">
          <SectionHeader icon="BarChart3" title={t("dash.results")} />
          <div className="flex-1">
            <DashboardStatsStrip stats={stats.data} loading={stats.loading} compact stacked />
          </div>
        </div>
        <ContinueLearning data={continuing.data} loading={continuing.loading} />
      </div>

      <section>
        <SectionHeader icon="Trophy" title={t("dash.achievements")} />
        <Achievements stats={stats.data} loading={stats.loading} />
      </section>

      <section>
        <SectionHeader icon="ClipboardList" title={t("dash.popular")} href="/app/tests" linkLabel={t("dash.viewAll")} />
        <ExamCardGrid rail exams={exams.data ?? []} loading={exams.loading} />
      </section>
    </div>
  );
}
