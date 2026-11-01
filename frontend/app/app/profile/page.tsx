"use client";

import { useLanguage } from "@/components/providers/LanguageProvider";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Crown, LogOut } from "lucide-react";
import { SectionHeader } from "@/components/ui/SectionHeader";
import { Skeleton } from "@/components/ui/Skeleton";
import { Achievements } from "@/features/dashboard/Achievements";
import { ActivityPanels } from "@/features/dashboard/ActivityPanels";
import { DashboardStatsStrip } from "@/features/dashboard/DashboardStats";
import { ReviewForm } from "@/features/dashboard/ReviewForm";
import { TelegramCard } from "@/features/dashboard/TelegramCard";
import { ProfileHero } from "@/features/profile/ProfileHero";
import { meApi } from "@/lib/catalogApi";
import { useAsync } from "@/lib/hooks/useAsync";
import { useCurrentUser } from "@/lib/hooks/useCurrentUser";
import { useIsMiniApp } from "@/lib/hooks/useIsMiniApp";
import { subscriptionOf } from "@/lib/subscription";
import { api, logout, type AttemptListItem } from "@/lib/studentApi";

const LANGUAGE_LABEL: Record<string, string> = { uz: "O'zbekcha", ru: "Русский", en: "English" };

export default function ProfilePage() {
  const router = useRouter();
  const me = useCurrentUser();
  const plan = subscriptionOf(me);
  const { t } = useLanguage();
  const inMiniApp = useIsMiniApp();
  const stats = useAsync(() => meApi.stats(), []);
  const attempts = useAsync(() => api<AttemptListItem[]>("/attempts"), []);

  const details = [
    { label: t("prof.name"), value: me?.name },
    { label: "Email", value: me?.email },
    { label: t("prof.phone"), value: me?.phone },
    { label: t("prof.language"), value: me ? (LANGUAGE_LABEL[me.language] ?? me.language) : null },
  ];

  return (
    <div className="flex flex-col gap-6 lg:gap-16">
      <ProfileHero user={me} stats={stats.data} statsLoading={stats.loading} />

      <DashboardStatsStrip stats={stats.data} loading={stats.loading} />

      <section>
        <SectionHeader icon="Trophy" title={t("dash.achievements")} />
        <Achievements stats={stats.data} loading={stats.loading} />
      </section>

      <section>
        <SectionHeader icon="TrendingUp" title={t("prof.activity")} href="/app/results" />
        <ActivityPanels attempts={attempts.data} loading={attempts.loading} />
      </section>

      <section>
        <SectionHeader icon="Target" title={t("prof.account")} />
        <div className="grid gap-3 sm:gap-6 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
          <div className="card p-4 sm:p-6">
            {!me ? (
              <Skeleton className="h-32 w-full" />
            ) : (
              <dl className="divide-y divide-line">
                {details.map(({ label, value }) => (
                  <div key={label} className="flex items-center justify-between gap-4 py-2.5 first:pt-0 sm:py-3.5 last:pb-0">
                    <dt className="text-sm text-muted">{label}</dt>
                    <dd className="truncate text-sm font-semibold text-ink">{value || "—"}</dd>
                  </div>
                ))}
              </dl>
            )}
          </div>

          <div className="flex flex-col gap-3 sm:gap-4">
            <Link
              href="/app/premium"
              className="card neon-card acc-amber focusable group flex items-center gap-4 p-5 sm:gap-6 sm:p-8"
            >
              <span className="neon-chip tint-amber flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl sm:h-20 sm:w-20 sm:rounded-3xl">
                <Crown className="h-8 w-8 sm:h-10 sm:w-10" aria-hidden />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-medium text-muted sm:text-base">{t("sub.yours")}</span>
                <span className="mt-1 flex flex-wrap items-center gap-3">
                  <span className="neon-title text-2xl font-extrabold text-ink sm:text-4xl">{t(`plan.${plan.key}`)}</span>
                  <span className={`rounded-full px-3 py-1 text-xs font-bold uppercase tracking-wide sm:text-sm ${plan.badge}`}>
                    {plan.key === "free" ? t("sub.limited") : t("sub.active")}
                  </span>
                </span>
                <span className="mt-2 block text-sm text-muted sm:text-base">
                  {plan.key === "free" ? t("sub.chooseHint") : t("sub.manageHint")}
                </span>
              </span>
              <ArrowRight className="h-6 w-6 shrink-0 text-muted transition-transform group-hover:translate-x-1" />
            </Link>

            {!inMiniApp && <button
              type="button"
              onClick={async () => {
                await logout();
                router.replace("/");
              }}
              className="btn-ghost focusable h-11 justify-start gap-3 px-4 text-sm sm:h-12 sm:px-5 sm:text-base"
            >
              <LogOut className="h-5 w-5 text-muted" aria-hidden />
              {t("prof.signOut")}
            </button>}
          </div>
        </div>
      </section>

      <div className="grid gap-3 sm:gap-6 lg:grid-cols-2">
        <ReviewForm />
        <TelegramCard />
      </div>
    </div>
  );
}
