"use client";

import { QuestionOut } from "@/lib/studentApi";
import { LocalAnswer } from "@/lib/useExam";

/**
 * Tech spec: "savollar to'ri: javob berilmagan va belgilangan savollar
 * ajralib turadi; istalgan savolga qaytish yoki 'Keyingi' bosib modulni
 * topshirish. Vaqt tugasa, bu sahifa ham avtomatik yopiladi."
 */
export function CheckYourWork({
  questions,
  answers,
  sectionLabel,
  submitting,
  onJump,
  onSubmit,
}: {
  questions: QuestionOut[];
  answers: Record<string, LocalAnswer>;
  sectionLabel: string;
  submitting: boolean;
  onJump: (index: number) => void;
  onSubmit: () => void;
}) {
  const unanswered = questions.filter((q) => !answers[q.id]?.value);
  const marked = questions.filter((q) => answers[q.id]?.marked);

  return (
    <div className="mx-auto flex h-full max-w-3xl flex-col overflow-y-auto p-6">
      <h1 className="mb-1 text-2xl font-bold text-ink">Check your work</h1>
      <p className="mb-5 text-sm text-muted">
        {sectionLabel} — modulni topshirishdan oldin javoblaringizni tekshiring. Topshirgandan
        keyin bu modulga qaytib bo&apos;lmaydi.
      </p>

      <div className="mb-5 flex gap-4 text-sm">
        <span className="rounded-lg bg-card px-3 py-1 text-ink">
          Javob berilgan: <b>{questions.length - unanswered.length}</b> / {questions.length}
        </span>
        {unanswered.length > 0 && (
          <span className="rounded-lg bg-red-500/15 px-3 py-1 text-red-400">
            Javobsiz: <b>{unanswered.length}</b>
          </span>
        )}
        {marked.length > 0 && (
          <span className="rounded-lg bg-amber-400/15 px-3 py-1 text-amber-400">
            Belgilangan: <b>{marked.length}</b>
          </span>
        )}
      </div>

      <div className="mb-6 grid grid-cols-6 gap-2 sm:grid-cols-9">
        {questions.map((q, i) => {
          const a = answers[q.id];
          const answered = Boolean(a?.value);
          return (
            <button
              key={q.id}
              onClick={() => onJump(i)}
              className={`relative flex h-11 items-center justify-center rounded-xl text-sm font-bold ${
                answered
                  ? "border border-emerald-500/60 bg-emerald-500/15 text-emerald-400"
                  : "border-2 border-dashed border-red-400/70 text-red-400"
              }`}
            >
              {i + 1}
              {a?.marked && (
                <span className="absolute -right-1 -top-1 text-[10px]" aria-hidden>
                  🔖
                </span>
              )}
            </button>
          );
        })}
      </div>

      <button
        onClick={onSubmit}
        disabled={submitting}
        className="self-start rounded-lg bg-primary px-6 py-3 font-bold text-on-primary disabled:opacity-50"
      >
        {submitting ? "Topshirilmoqda..." : "Modulni topshirish"}
      </button>
    </div>
  );
}
