"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { ArrowLeft, CalendarClock, Clock, ListChecks, Megaphone, Radio } from "lucide-react";
import { useToast } from "@/components/admin/AdminProviders";
import { CenterLogo, ErrorBox, PHASE, RowsSkeleton, stagger, timeAgo } from "@/components/education/ui";
import { useLanguage } from "@/components/providers/LanguageProvider";
import { EmptyState } from "@/components/ui/EmptyState";
import { useAsync } from "@/lib/hooks/useAsync";
import { dateTime, eduApi, errorText, type MyExam, type MyTest } from "@/lib/educationApi";
import type { MessageKey } from "@/lib/i18n/messages";

const WINDOW: Record<MyTest["availability"], MessageKey> = { upcoming: "edu.sc.notStarted", open: "edu.sc.open", closed: "edu.sc.closed" };

/** "2 soat 5 daqiqa" / "03:12" style countdown to an instant. */
function useCountdown(iso: string): string | null {
  const { t } = useLanguage();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);
  const ms = new Date(iso).getTime() - now;
  if (ms <= 0) return null;
  const s = Math.floor(ms / 1000);
  const d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60);
  if (d > 0) return t("edu.cd.dh", { d, h });
  if (h > 0) return t("edu.cd.hm", { h, m });
  return `${String(m).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
}

function ExamCard({ exam, centerId, index }: { exam: MyExam; centerId: string; index: number }) {
  const { t } = useLanguage();
  const router = useRouter();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const left = useCountdown(exam.start_at);
  const live = exam.phase === "live" || (exam.phase === "upcoming" && left === null);
  const finished = exam.attempt_status === "submitted";

  const enter = async () => {
    setBusy(true);
    try {
      const run = await eduApi.startExam(exam.id);
      router.push(`/education/${centerId}/exam/${run.id}`);
    } catch (e) {
      toast.error(errorText(e));
      setBusy(false);
    }
  };

  return (
    <div className={`card edu-rise relative overflow-hidden p-5 ${live && !finished ? "border-green-500/50" : ""}`} style={stagger(index)}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="flex items-center gap-2 font-bold text-ink">
            {live && !finished && <span className="edu-live-dot h-2.5 w-2.5 rounded-full bg-green-500" aria-hidden />}
            <span className="truncate">{exam.title}</span>
          </p>
          <p className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted">
            <span className="flex items-center gap-1"><CalendarClock className="h-4 w-4" />{dateTime(exam.start_at)}</span>
            <span className="flex items-center gap-1"><Clock className="h-4 w-4" />{t("edu.minutes", { n: exam.duration_minutes })}</span>
            <span className="flex items-center gap-1"><ListChecks className="h-4 w-4" />{t("edu.questions", { n: exam.question_count })}</span>
          </p>
        </div>
        <span className={`rounded-full px-3 py-1 text-xs font-bold ${PHASE[exam.phase].cls}`}>{t(PHASE[exam.phase].key)}</span>
      </div>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        {exam.phase === "upcoming" && left ? (
          <p className="text-sm text-muted">{t("edu.sc.startsIn")} <b className="edu-tick inline-block text-lg tabular-nums text-primary">{left}</b></p>
        ) : <span />}
        <div className="flex items-center gap-2">
          {finished && exam.attempt_id && <Link href={`/education/${centerId}/result/${exam.attempt_id}`} className="btn-ghost focusable">{t("edu.result")}{exam.percentage !== null ? `: ${exam.percentage}%` : ""}</Link>}
          {!finished && live && exam.phase !== "ended" && exam.phase !== "cancelled" && (
            <button type="button" className="btn-primary focusable" disabled={busy} onClick={enter}>{busy ? t("edu.sc.opening") : exam.attempt_id ? t("edu.sc.resume") : t("edu.sc.enterExam")}</button>
          )}
          {!exam.attempt_id && exam.phase === "ended" && <span className="text-sm text-muted">{t("edu.sc.missed")}</span>}
        </div>
      </div>
    </div>
  );
}

export default function StudentCenterPage() {
  const { t } = useLanguage();
  const { centerId } = useParams<{ centerId: string }>();
  const router = useRouter();
  const toast = useToast();
  const [starting, setStarting] = useState<string | null>(null);
  const center = useAsync(() => eduApi.center(centerId), [centerId]);
  const tests = useAsync(() => eduApi.myTests(centerId), [centerId]);
  const exams = useAsync(() => eduApi.myExams(centerId), [centerId]);
  const news = useAsync(() => eduApi.announcements(centerId), [centerId]);

  // Staff opening the student URL are sent to their panel.
  useEffect(() => {
    if (center.data && center.data.my_role !== "student") router.replace(`/education/manage/${centerId}`);
  }, [center.data, centerId, router]);

  const start = async (tt: MyTest) => {
    setStarting(tt.id);
    try {
      const run = await eduApi.start(tt.id);
      router.push(`/education/${centerId}/exam/${run.id}`);
    } catch (e) {
      toast.error(errorText(e));
      setStarting(null);
      tests.reload();
    }
  };

  const activeExams = exams.data?.filter((e) => e.phase !== "cancelled") ?? [];

  return (
    <div className="mx-auto w-full max-w-4xl">
      <Link href="/education" className="focusable mb-4 inline-flex items-center gap-1.5 rounded text-sm text-muted hover:text-primary"><ArrowLeft className="h-4 w-4" /> {t("edu.myCenters")}</Link>
      {center.data && (
        <header className="edu-hero edu-rise mb-6 flex items-center gap-4 rounded-3xl p-5 text-white sm:p-6">
          <CenterLogo src={center.data.logo_url} name={center.data.name} size={64} />
          <div className="relative z-10 min-w-0">
            <h1 className="truncate text-2xl font-extrabold tracking-tight">{center.data.name}</h1>
            {center.data.description && <p className="line-clamp-2 text-sm text-white/75">{center.data.description}</p>}
          </div>
        </header>
      )}
      <ErrorBox message={center.error ?? tests.error ?? exams.error} />

      {activeExams.length > 0 && (
        <section className="mb-8" aria-label={t("edu.sc.liveExams")}>
          <h2 className="mb-3 flex items-center gap-2 text-lg font-bold text-ink"><Radio className="h-5 w-5 text-primary" /> {t("edu.sc.exams")}</h2>
          <div className="space-y-3">{activeExams.map((e, i) => <ExamCard key={e.id} exam={e} centerId={centerId} index={i} />)}</div>
        </section>
      )}

      {news.data && news.data.length > 0 && (
        <section className="mb-8" aria-label={t("edu.sc.news")}>
          <h2 className="mb-3 flex items-center gap-2 text-lg font-bold text-ink"><Megaphone className="h-5 w-5 text-primary" /> {t("edu.sc.news")}</h2>
          <div className="space-y-3">
            {news.data.slice(0, 3).map((a, i) => (
              <article key={a.id} className="card edu-rise p-4" style={stagger(i)}>
                <p className="font-semibold text-ink">{a.title}</p>
                {a.body && <p className="mt-1 whitespace-pre-line text-sm text-muted">{a.body}</p>}
                <p className="mt-2 text-xs text-muted">{a.author_name ?? t("edu.sc.centerDefault")} · {timeAgo(a.created_at, t)}</p>
              </article>
            ))}
          </div>
        </section>
      )}

      <h2 className="mb-3 text-lg font-bold text-ink">{t("edu.sc.myTests")}</h2>
      {tests.loading && !tests.data ? <RowsSkeleton /> : tests.data && tests.data.length === 0 ? (
        <EmptyState icon="ClipboardList" title={t("edu.sc.noTests")} description={t("edu.sc.noTestsHint")} />
      ) : (
        <div className="space-y-3">
          {tests.data?.map((tt, i) => {
            const left = tt.max_attempts - tt.attempts_used;
            const canStart = tt.availability === "open" && (left > 0 || tt.in_progress_attempt_id);
            return (
              <div key={tt.id} className="card edu-rise edu-lift flex flex-wrap items-center justify-between gap-4 p-5" style={stagger(i)}>
                <div className="min-w-0">
                  <p className="font-bold text-ink">{tt.title}</p>
                  {tt.description && <p className="mt-0.5 line-clamp-2 text-sm text-muted">{tt.description}</p>}
                  <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted">
                    <span className="flex items-center gap-1"><ListChecks className="h-4 w-4" /> {t("edu.questions", { n: tt.question_count })}</span>
                    <span className="flex items-center gap-1"><Clock className="h-4 w-4" /> {t("edu.minutes", { n: tt.duration_minutes })}</span>
                    <span>{t("edu.sc.attempts", { used: tt.attempts_used, max: tt.max_attempts })}</span>
                    <span>{t(WINDOW[tt.availability])}</span>
                  </p>
                  {(tt.start_at || tt.end_at) && <p className="mt-1 text-xs text-muted">{tt.start_at ? t("edu.sc.startsAt", { date: dateTime(tt.start_at) }) : ""} {tt.end_at ? t("edu.sc.endsAt", { date: dateTime(tt.end_at) }) : ""}</p>}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {tt.last_attempt_id && <Link href={`/education/${centerId}/result/${tt.last_attempt_id}`} className="btn-ghost focusable">{t("edu.result")}{tt.last_percentage !== null ? `: ${tt.last_percentage}%` : ""}</Link>}
                  <button type="button" className="btn-primary focusable" disabled={!canStart || starting === tt.id} onClick={() => start(tt)}>{starting === tt.id ? t("edu.sc.opening") : tt.in_progress_attempt_id ? t("edu.sc.resume") : t("edu.sc.begin")}</button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
