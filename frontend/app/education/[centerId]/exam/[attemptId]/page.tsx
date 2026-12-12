"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { ExamTimer } from "@/components/education/ExamTimer";
import { useConfirm, useToast } from "@/components/admin/AdminProviders";
import { ErrorBox, inputCls } from "@/components/education/ui";
import { useLanguage } from "@/components/providers/LanguageProvider";
import { ApiError } from "@/lib/studentApi";
import { useServerTimer } from "@/lib/useServerTimer";
import { eduApi, errorText, type Run } from "@/lib/educationApi";

const SAVE_DELAY_MS = 800;

/**
 * Center exam screen. The deadline comes from the server and is enforced
 * there; this page only shows the countdown, autosaves answers and submits
 * when the timer reaches zero.
 */
export default function ExamPage() {
  const { centerId, attemptId } = useParams<{ centerId: string; attemptId: string }>();
  const router = useRouter();
  const { t } = useLanguage();
  const toast = useToast();
  const confirm = useConfirm();
  const [run, setRun] = useState<Run | null>(null);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [index, setIndex] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [saveState, setSaveState] = useState<"saved" | "saving" | "error">("saved");
  const [submitting, setSubmitting] = useState(false);

  const dirty = useRef<Record<string, string>>({});
  const timerRef = useRef<number | null>(null);
  const finished = useRef(false);

  const goResult = useCallback(() => router.replace(`/education/${centerId}/result/${attemptId}`), [router, centerId, attemptId]);

  useEffect(() => {
    eduApi
      .attempt(attemptId)
      .then((r) => {
        setRun(r);
        setAnswers(r.answers);
      })
      .catch((e) => {
        // 409 = already submitted or time is up: the result page has the outcome.
        if (e instanceof ApiError && e.status === 409) goResult();
        else setError(errorText(e));
      });
  }, [attemptId, goResult]);

  const flush = useCallback(async () => {
    const batch = dirty.current;
    if (Object.keys(batch).length === 0) return true;
    dirty.current = {};
    setSaveState("saving");
    try {
      await eduApi.saveAnswers(attemptId, batch);
      setSaveState("saved");
      return true;
    } catch (e) {
      if (e instanceof ApiError && e.status === 409) {
        finished.current = true;
        goResult();
        return false;
      }
      dirty.current = { ...batch, ...dirty.current }; // keep for retry
      setSaveState("error");
      return false;
    }
  }, [attemptId, goResult]);

  const choose = (qid: string, value: string) => {
    setAnswers((a) => ({ ...a, [qid]: value }));
    dirty.current[qid] = value;
    setSaveState("saving");
    if (timerRef.current) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(flush, SAVE_DELAY_MS);
  };

  // Retry failed saves while the page is open; flush when the tab is hidden.
  useEffect(() => {
    const retry = window.setInterval(() => Object.keys(dirty.current).length > 0 && flush(), 10_000);
    const onHide = () => document.visibilityState === "hidden" && flush();
    document.addEventListener("visibilitychange", onHide);
    return () => {
      window.clearInterval(retry);
      document.removeEventListener("visibilitychange", onHide);
    };
  }, [flush]);

  const submit = useCallback(async () => {
    if (finished.current) return;
    finished.current = true;
    setSubmitting(true);
    if (timerRef.current) window.clearTimeout(timerRef.current);
    try {
      await eduApi.submit(attemptId, { ...answers, ...dirty.current });
      goResult();
    } catch (e) {
      finished.current = false;
      setSubmitting(false);
      toast.error(errorText(e));
    }
  }, [answers, attemptId, goResult, toast]);

  const remaining = useServerTimer(run?.deadline, run?.server_now);
  useEffect(() => {
    if (run && remaining === 0) void submit(); // time is up: send what we have
  }, [remaining, run, submit]);

  const answered = useMemo(() => Object.values(answers).filter((v) => v !== "").length, [answers]);

  const onSubmitClick = async () => {
    const left = (run?.questions.length ?? 0) - answered;
    const ok = await confirm({
      title: t("edu.ex.finishTitle"),
      message: left > 0 ? t("edu.ex.unanswered", { n: left }) : t("edu.ex.noChange"),
      confirmLabel: t("edu.ex.finish"),
    });
    if (ok) await submit();
  };

  if (error) return <div className="mx-auto max-w-xl pt-8"><ErrorBox message={error} /></div>;
  if (!run) return <div className="mx-auto max-w-3xl"><div className="skeleton h-96 w-full" /></div>;

  const q = run.questions[index];
  const total = run.questions.length;

  return (
    <div className="mx-auto w-full max-w-4xl">
      <div className="card sticky top-2 z-10 mb-4 flex flex-wrap items-center justify-between gap-3 px-4 py-3">
        <div className="min-w-0">
          <p className="truncate font-bold text-ink">{run.test_title}</p>
          <p className="text-xs text-muted">
            {t("edu.ex.answered", { a: answered, n: total })} ·{" "}
            {saveState === "saving" ? t("edu.saving") : saveState === "error" ? t("edu.ex.saveError") : t("edu.ex.saved")}
          </p>
        </div>
        <div className="flex items-center gap-3">
          <ExamTimer remainingMs={remaining} totalMs={new Date(run.deadline).getTime() - new Date(run.started_at).getTime()} />
          <button type="button" className="btn-primary focusable" disabled={submitting} onClick={onSubmitClick}>
            {submitting ? t("edu.ex.sending") : t("edu.ex.finish")}
          </button>
        </div>
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-card-hover" role="progressbar" aria-valuemin={0} aria-valuemax={total} aria-valuenow={answered}>
        <div className="h-full rounded-full bg-primary transition-all" style={{ width: `${total ? (100 * answered) / total : 0}%` }} />
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-[1fr_220px]">
        <div key={q.id} className="card edu-pop p-5 sm:p-6">
          <p className="mb-3 text-sm font-semibold text-muted">{t("edu.ex.qOf", { i: index + 1, n: total })}</p>
          {q.passage && <p className="mb-4 whitespace-pre-line rounded-xl bg-card-hover p-4 text-sm text-ink">{q.passage}</p>}
          <p className="whitespace-pre-line text-lg font-medium text-ink">{q.prompt}</p>
          <div className="mt-5 space-y-2.5">
            {q.type === "mcq" ? (
              q.options.map((o, i) => {
                const picked = answers[q.id] === o.key;
                return (
                  <button
                    key={o.key}
                    type="button"
                    onClick={() => choose(q.id, o.key)}
                    aria-pressed={picked}
                    className={`focusable flex w-full items-start gap-3 rounded-xl border px-4 py-3 text-left transition-all duration-200 active:scale-[0.99] ${picked ? "border-primary bg-primary/10 shadow-[0_4px_18px_-4px_rgb(var(--primary)/0.3)] ring-1.5 ring-primary text-ink" : "border-line bg-card hover:border-primary/50 hover:bg-card-hover"}`}
                  >
                    <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-sm font-bold ${picked ? "bg-primary text-on-primary" : "bg-card-hover text-muted"}`}>
                      {String.fromCharCode(65 + i)}
                    </span>
                    <span className="pt-0.5 text-ink">{o.text}</span>
                  </button>
                );
              })
            ) : (
              <input className={inputCls} value={answers[q.id] ?? ""} maxLength={255} placeholder={t("edu.ex.typeAnswer")} onChange={(e) => choose(q.id, e.target.value)} />
            )}
          </div>
          <div className="mt-6 flex justify-between">
            <button type="button" className="btn-ghost focusable" disabled={index === 0} onClick={() => setIndex(index - 1)}>
              <ChevronLeft className="h-4 w-4" /> {t("edu.prev")}
            </button>
            <button type="button" className="btn-ghost focusable" disabled={index === total - 1} onClick={() => setIndex(index + 1)}>
              {t("edu.next")} <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>

        <nav aria-label={t("edu.ex.questions")} className="card h-fit p-4">
          <p className="mb-3 text-sm font-semibold text-ink">{t("edu.ex.questions")}</p>
          <div className="grid grid-cols-6 gap-1.5 sm:grid-cols-8 lg:grid-cols-4">
            {run.questions.map((item, i) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setIndex(i)}
                aria-label={answers[item.id] ? t("edu.ex.qNavAnswered", { i: i + 1 }) : t("edu.ex.qNav", { i: i + 1 })}
                aria-current={i === index}
                className={`focusable h-9 rounded-lg text-sm font-semibold ${i === index ? "bg-primary text-on-primary" : answers[item.id] ? "tint-blue" : "bg-card-hover text-muted"}`}
              >
                {i + 1}
              </button>
            ))}
          </div>
        </nav>
      </div>
    </div>
  );
}
