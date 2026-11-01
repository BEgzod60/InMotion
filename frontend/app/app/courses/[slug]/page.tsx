"use client";

import { useState } from "react";
import { useParams } from "next/navigation";
import { Check, Clock, Lock, PlayCircle } from "lucide-react";
import { PageHeader } from "@/components/ui/PageHeader";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { Skeleton } from "@/components/ui/Skeleton";
import { catalogApi, meApi } from "@/lib/catalogApi";
import { useAsync } from "@/lib/hooks/useAsync";
import { ApiError } from "@/lib/studentApi";

export default function CourseDetailPage() {
  const slug = String(useParams().slug ?? "");
  const course = useAsync(() => catalogApi.course(slug), [slug]);
  const [done, setDone] = useState<string[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const data = course.data;
  const completed = done ?? data?.completed_lesson_ids ?? [];
  const enrolled = data?.progress_percent != null || done != null;
  const percent = data?.lesson_count
    ? Math.round((completed.length / data.lesson_count) * 100)
    : 0;

  async function enroll() {
    if (!data) return;
    setBusy(true);
    setError(null);
    try {
      await meApi.enroll(data.id);
      setDone([]);
      course.reload();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Kursga yozilib bo'lmadi");
    } finally {
      setBusy(false);
    }
  }

  async function toggle(lessonId: string) {
    if (!data) return;
    const next = !completed.includes(lessonId);
    setError(null);
    try {
      const res = await meApi.setLessonProgress(data.id, lessonId, next);
      setDone(res.completed_lesson_ids);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Progressni saqlab bo'lmadi");
    }
  }

  if (course.loading) {
    return <Skeleton className="h-96 w-full rounded-3xl" />;
  }

  if (course.error || !data) {
    return (
      <div className="card p-6">
        <p className="text-sm text-rose-300">{course.error ?? "Kurs topilmadi"}</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        icon="GraduationCap"
        title={data.title}
        description={data.description ?? undefined}
        actions={
          enrolled ? (
            <div className="min-w-[180px]">
              <div className="mb-1.5 flex justify-between text-xs text-muted">
                <span>Progress</span>
                <span className="font-semibold text-primary">{percent}%</span>
              </div>
              <ProgressBar value={percent} label="Kurs progressi" />
            </div>
          ) : (
            <button type="button" onClick={enroll} disabled={busy} className="btn-primary focusable">
              {busy ? "Yozilmoqda..." : "Kursga yozilish"}
            </button>
          )
        }
      />

      <div className="flex flex-wrap gap-2 text-xs text-muted">
        <span className="chip">{data.category_name ?? "Kurs"}</span>
        <span className="chip">{data.lesson_count} dars</span>
        {data.total_minutes > 0 && <span className="chip">{data.total_minutes} daqiqa</span>}
        <span className="chip">{data.price_type === "free" ? "Bepul" : "Pullik"}</span>
      </div>

      {error && (
        <p role="alert" className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-2.5 text-sm text-rose-300">
          {error}
        </p>
      )}

      {data.modules.length === 0 ? (
        <div className="card p-6 text-sm text-muted">
          Bu kursda hali dars yo&apos;q. Admin panelda modul va dars qo&apos;shing.
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          {data.modules.map((module, index) => (
            <section key={module.id} className="card overflow-hidden">
              <h2 className="border-b border-line px-5 py-3.5 text-sm font-bold text-ink">
                {index + 1}. {module.title}
              </h2>
              <ul className="divide-y divide-line">
                {module.lessons.map((lesson) => {
                  const isDone = completed.includes(lesson.id);
                  const locked = !enrolled && !lesson.is_free;
                  return (
                    <li key={lesson.id} className="flex items-center gap-3 px-5 py-3">
                      <button
                        type="button"
                        onClick={() => toggle(lesson.id)}
                        disabled={!enrolled}
                        aria-pressed={isDone}
                        aria-label={`${lesson.title} — ${isDone ? "bajarildi" : "bajarilmagan"}`}
                        className={`focusable flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border transition-colors ${
                          isDone
                            ? "border-primary bg-primary text-on-primary"
                            : "border-line text-muted hover:bg-card-hover disabled:opacity-40"
                        }`}
                      >
                        {isDone ? <Check className="h-4 w-4" /> : <PlayCircle className="h-4 w-4" />}
                      </button>
                      <span className="min-w-0 flex-1">
                        <span className={`block truncate text-sm ${isDone ? "text-muted line-through" : "text-ink"}`}>
                          {lesson.title}
                        </span>
                      </span>
                      {lesson.duration_minutes > 0 && (
                        <span className="flex shrink-0 items-center gap-1 text-xs text-muted">
                          <Clock className="h-3.5 w-3.5" aria-hidden />
                          {lesson.duration_minutes} daq
                        </span>
                      )}
                      {locked && <Lock className="h-4 w-4 shrink-0 text-muted" aria-label="Yopiq" />}
                      {lesson.is_free && !enrolled && <span className="chip shrink-0 text-primary">Bepul</span>}
                    </li>
                  );
                })}
                {module.lessons.length === 0 && (
                  <li className="px-5 py-3 text-sm text-muted">Darslar hali qo&apos;shilmagan.</li>
                )}
              </ul>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
