"use client";

import { useLanguage } from "@/components/providers/LanguageProvider";
import Image from "next/image";
import { useState } from "react";
import { Medal, Timer, Trophy, Users } from "lucide-react";
import { Icon } from "@/components/ui/Icon";
import { EmptyState } from "@/components/ui/EmptyState";
import { SectionHeader } from "@/components/ui/SectionHeader";
import { Skeleton } from "@/components/ui/Skeleton";
import { ExamCardGrid } from "@/features/catalog/ExamCardGrid";
import { catalogApi } from "@/lib/catalogApi";
import { useAsync } from "@/lib/hooks/useAsync";
import type { CategoryDetail, LeaderboardEntry } from "@/types/catalog";

const ALL = "";

function formatDuration(seconds: number | null): string {
  if (seconds === null) return "—";
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  const mm = String(m).padStart(h ? 2 : 1, "0");
  return `${h ? `${h}:` : ""}${mm}:${String(s).padStart(2, "0")}`;
}

/** Gold / silver / bronze for the podium, plain for the rest. */
function rankBadge(rank: number): string {
  if (rank === 1) return "bg-[#F5B731]/25 text-[#F5B731]";
  if (rank === 2) return "bg-slate-300/20 text-slate-300";
  if (rank === 3) return "bg-orange-400/20 text-orange-400";
  return "bg-card-hover text-muted";
}

function Row({ entry }: { entry: LeaderboardEntry }) {
  const { t } = useLanguage();
  return (
    <li
      className={`flex items-center gap-3 rounded-xl px-3 py-2.5 sm:px-4 ${
        entry.is_me ? "bg-primary/15 ring-1 ring-primary/50" : "bg-card-hover"
      }`}
    >
      <span
        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-bold ${rankBadge(entry.rank)}`}
      >
        {entry.rank}
      </span>
      <span className="min-w-0 flex-1 truncate text-sm font-semibold text-ink sm:text-base">
        {entry.name}
        {entry.is_me && <span className="ml-2 text-xs font-bold text-primary">{t("olymp.you")}</span>}
      </span>
      <span className="text-sm font-bold text-primary sm:text-base">{entry.score}</span>
      <span className="hidden w-16 text-right text-sm tabular-nums text-muted sm:block">
        {formatDuration(entry.duration_seconds)}
      </span>
    </li>
  );
}

/**
 * The Olympiad page: a banner, a tab per section (SAT, DTM, Milliy sertifikat…)
 * and for the chosen section the student ranking plus that section's exams.
 * Sections come from the live category list, so a new direction added in the
 * admin panel gets its own tab and its own ranking automatically.
 */
export function OlympiadView({ detail }: { detail: CategoryDetail }) {
  const { t, tx } = useLanguage();
  const gold = detail.accent ?? "#F5B731";
  const [section, setSection] = useState<string>(ALL);

  const categories = useAsync(() => catalogApi.categories(), []);
  const board = useAsync(() => catalogApi.leaderboard(section || undefined), [section]);
  const exams = useAsync(
    () => catalogApi.exams({ category: section || undefined, limit: 60 }),
    [section]
  );

  const sections = (categories.data ?? []).filter((c) => !c.accent && !c.parent_id);
  const active = sections.find((c) => c.slug === section);
  const data = board.data;

  return (
    <div className="flex flex-col gap-6 lg:gap-10">
      {/* banner */}
      <section className="relative isolate overflow-hidden rounded-3xl border border-white/10 bg-navy">
        <div
          className="absolute inset-0 -z-10 opacity-[0.12]"
          style={{
            backgroundImage:
              "linear-gradient(45deg, #fff 1px, transparent 1px), linear-gradient(-45deg, #fff 1px, transparent 1px)",
            backgroundSize: "34px 34px",
          }}
          aria-hidden
        />
        <div
          className="absolute inset-0 -z-10 bg-[radial-gradient(700px_320px_at_85%_30%,rgba(168,85,247,0.45)_0%,rgba(46,16,101,0)_70%)]"
          aria-hidden
        />
        <div className="px-5 py-6 pr-28 sm:px-10 sm:py-10 sm:pr-52 lg:pr-72">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-2.5 py-1 text-xs font-semibold text-white/90">
            <Trophy className="h-3.5 w-3.5" style={{ color: gold }} aria-hidden />
            {t("olymp.badge")}
          </span>
          <h1 className="mt-3 text-2xl font-extrabold tracking-tight text-white sm:text-4xl">
            {tx(detail.name)}
          </h1>
          <p className="mt-2 text-sm font-semibold sm:text-lg" style={{ color: gold }}>
            {tx(detail.description) || t("olymp.fallback")}
          </p>
          <div className="mt-4 flex flex-wrap gap-2 text-xs font-semibold text-white/85 sm:text-sm">
            <span className="inline-flex items-center gap-1.5 rounded-lg bg-white/10 px-3 py-1.5">
              <Users className="h-4 w-4" aria-hidden />
              {t("olymp.participants", { n: data?.participants ?? 0 })}
            </span>
            <span className="rounded-lg bg-white/10 px-3 py-1.5">{sections.length} ta bo&apos;lim</span>
          </div>
        </div>
        <div
          className="pointer-events-none absolute right-3 top-1/2 w-24 -translate-y-[56%] sm:right-10 sm:w-44 lg:w-56"
          aria-hidden
        >
          <div className="animate-mascot-hover">
            <Image
              src="/images/olimpiada-mascot.png"
              alt=""
              width={520}
              height={520}
              className="h-auto w-full drop-shadow-2xl"
            />
          </div>
        </div>
      </section>

      {/* section tabs */}
      <div
        role="tablist"
        aria-label={t("olymp.sections")}
        className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {[{ slug: ALL, name: t("olymp.allTab"), icon: "Trophy" }, ...sections].map((tab) => {
          const selected = tab.slug === section;
          return (
            <button
              key={tab.slug || "all"}
              role="tab"
              aria-selected={selected}
              onClick={() => setSection(tab.slug)}
              className={`focusable flex shrink-0 items-center gap-2 rounded-full border px-4 py-2 text-sm font-semibold transition ${
                selected
                  ? "border-primary bg-primary text-white"
                  : "border-line bg-surface text-muted hover:text-ink"
              }`}
            >
              <Icon name={tab.icon} className="h-4 w-4" />
              {tx(tab.name)}
            </button>
          );
        })}
      </div>

      {/* ranking */}
      <section>
        <SectionHeader icon="Medal" title={`Reyting · ${active?.name ?? "Barcha bo'limlar"}`} />
        <div className="rounded-2xl border border-line bg-surface p-3 sm:p-5">
          <p className="mb-3 flex items-center justify-between px-1 text-sm text-muted">
            <span>Ishtirokchilar: {data?.participants ?? 0}</span>
            <span className="hidden items-center gap-1 sm:flex">
              <Timer className="h-4 w-4" aria-hidden /> vaqt
            </span>
          </p>

          {board.loading ? (
            <div className="space-y-2">
              {Array.from({ length: 4 }).map((_, i) => (
                <Skeleton key={i} className="h-11 w-full rounded-xl" />
              ))}
            </div>
          ) : data && data.entries.length > 0 ? (
            <ol className="space-y-2">
              {data.entries.map((entry) => (
                <Row key={`${entry.rank}-${entry.name}`} entry={entry} />
              ))}
              {/* The student's own place when they are below the shown list. */}
              {data.me && !data.entries.some((e) => e.is_me) && (
                <>
                  <li className="text-center text-muted" aria-hidden>⋯</li>
                  <Row entry={data.me} />
                </>
              )}
            </ol>
          ) : (
            <EmptyState
              icon="Medal"
              title={t("olymp.emptyRank")}
              description={t("olymp.emptyRankHint")}
            />
          )}

          {data && !data.me && data.entries.length > 0 && (
            <p className="mt-3 px-1 text-sm text-muted">{t("olymp.notRanked")}</p>
          )}
        </div>
      </section>

      {/* that section's exams */}
      <section>
        <SectionHeader icon="ClipboardList" title={t("olymp.testsIn", { name: active ? tx(active.name) : t("olymp.allTab") })} />
        <ExamCardGrid
          exams={exams.data ?? []}
          loading={exams.loading}
          emptyTitle={t("tests.empty")}
          emptyDescription={t("tests.emptyHint")}
        />
      </section>
    </div>
  );
}
