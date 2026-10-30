"use client";

import { Achievements } from "@/features/dashboard/Achievements";
import { ContinueLearning } from "@/features/dashboard/ContinueLearning";
import { DashboardHero } from "@/features/dashboard/DashboardHero";
import { DashboardStatsStrip } from "@/features/dashboard/DashboardStats";
import { CategoryGrid } from "@/features/catalog/CategoryGrid";
import { ExamCardGrid } from "@/features/catalog/ExamCardGrid";
import { SectionHeader } from "@/components/ui/SectionHeader";
import { catalogApi, meApi } from "@/lib/catalogApi";
import { useAsync } from "@/lib/hooks/useAsync";
import { useCurrentUser } from "@/lib/hooks/useCurrentUser";
import { weekActivity } from "@/lib/progress";
import { api, type AttemptListItem } from "@/lib/studentApi";

/**
 * Top to bottom: what to do now and your level/week (hero), how you are
 * doing (stats), what you left unfinished, your badges, where to go next,
 * and what to try.
 * Activity charts, reviews and the Telegram card live on the profile page.
 */
export default function DashboardPage() {
  const user = useCurrentUser();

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

      <DashboardStatsStrip stats={stats.data} loading={stats.loading} compact />

      <ContinueLearning data={continuing.data} loading={continuing.loading} />

      <section>
        <SectionHeader icon="Trophy" title="Yutuqlaringiz" />
        <Achievements stats={stats.data} loading={stats.loading} />
      </section>

      <section>
        <SectionHeader icon="Library" title="Imtihon yo'nalishlari" />
        <CategoryGrid categories={categories.data ?? []} loading={categories.loading} />
      </section>

      <section>
        <SectionHeader icon="ClipboardList" title="Mashhur imtihonlar" href="/app/tests" />
        <ExamCardGrid rail exams={exams.data ?? []} loading={exams.loading} />
      </section>
    </div>
  );
}
