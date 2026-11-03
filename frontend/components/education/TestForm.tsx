"use client";

import { useEffect, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { ErrorBox, Field, inputCls } from "@/components/education/ui";
import type { QuestionDraft, TestConfig } from "@/lib/educationApi";

export type TestFormValue = TestConfig & { questions: QuestionDraft[] };

export const emptyQuestion = (): QuestionDraft => ({ type: "mcq", prompt: "", options: { A: "", B: "", C: "", D: "" }, answer: "A" });

export const emptyTest = (): TestFormValue => ({
  title: "", description: "", subject: null, difficulty: "medium", duration_minutes: 45, passing_score: 60, max_attempts: 1,
  start_at: null, end_at: null, shuffle_questions: false, shuffle_answers: false, show_results: true, review_answers: true,
  questions: [emptyQuestion()],
});

// <input type="datetime-local"> works in local time; the API wants an instant.
const toLocalInput = (iso: string | null) => {
  if (!iso) return "";
  const d = new Date(iso);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
};
const fromLocalInput = (v: string) => (v ? new Date(v).toISOString() : null);

function Toggle({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex cursor-pointer items-center gap-2.5 text-sm text-ink">
      <input type="checkbox" className="h-4 w-4 accent-[rgb(var(--primary))]" checked={checked} onChange={(e) => onChange(e.target.checked)} /> {label}
    </label>
  );
}

/** Manual question builder + test settings. Used for both creating and editing a draft. */
export function TestForm({
  initial, submitLabel, lockStructure, append, onSubmit, onCancel,
}: {
  initial: TestFormValue;
  /** Drafts from import / AI / the bank. A new `id` appends them without touching what was typed. */
  append?: { id: number; questions: QuestionDraft[]; flagged: { index: number; reasons: string[] }[] } | null;
  submitLabel: string;
  /** True once attempts exist: questions and duration can no longer change. */
  lockStructure?: boolean;
  onSubmit: (value: TestFormValue) => Promise<void>;
  onCancel: () => void;
}) {
  const [v, setV] = useState<TestFormValue>(initial);
  const [flags, setFlags] = useState<Record<number, string[]>>({});
  const [lastAppend, setLastAppend] = useState(0);

  useEffect(() => {
    if (!append || append.id === lastAppend) return;
    setLastAppend(append.id);
    setV((s) => {
      const kept = s.questions.filter((q) => q.prompt.trim()); // drop the empty starter question
      setFlags((old) => {
        const next: Record<number, string[]> = {};
        for (const [k, val] of Object.entries(old)) if (Number(k) < kept.length) next[Number(k)] = val;
        for (const f of append.flagged) next[kept.length + f.index] = f.reasons;
        return next;
      });
      return { ...s, questions: [...kept, ...append.questions] };
    });
  }, [append, lastAppend]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = <K extends keyof TestFormValue>(k: K, val: TestFormValue[K]) => setV((s) => ({ ...s, [k]: val }));
  const setQ = (i: number, patch: Partial<QuestionDraft>) => setV((s) => ({ ...s, questions: s.questions.map((q, j) => (j === i ? { ...q, ...patch } : q)) }));

  const validate = (): string | null => {
    if (v.title.trim().length < 3) return "Test nomi kamida 3 belgi bo'lsin";
    for (const [i, q] of v.questions.entries()) {
      if (!q.prompt.trim()) return `${i + 1}-savol matni bo'sh`;
      if (q.type === "mcq") {
        const filled = Object.entries(q.options).filter(([, t]) => t.trim());
        if (filled.length < 2) return `${i + 1}-savolda kamida 2 ta variant bo'lsin`;
        if (!q.options[q.answer]?.trim()) return `${i + 1}-savolning to'g'ri javobi bo'sh variantni ko'rsatmoqda`;
      } else if (!q.answer.trim()) return `${i + 1}-savolning javobi kiritilmagan`;
    }
    if (v.start_at && v.end_at && new Date(v.end_at) <= new Date(v.start_at)) return "Tugash vaqti boshlanishdan keyin bo'lishi kerak";
    return null;
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const problem = validate();
    if (problem) return setError(problem);
    setBusy(true);
    setError(null);
    // Drop empty option rows so the stored question only has real variants.
    const questions = v.questions.map((q) => (q.type === "mcq" ? { ...q, options: Object.fromEntries(Object.entries(q.options).filter(([, t]) => t.trim())) } : { ...q, options: {} }));
    try {
      await onSubmit({ ...v, questions, subject: v.subject?.trim() || null });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Xatolik");
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-6">
      <ErrorBox message={error} />
      <section className="card space-y-4 p-5 sm:p-6">
        <h2 className="text-lg font-bold text-ink">Sozlamalar</h2>
        <Field label="Nomi"><input className={inputCls} value={v.title} maxLength={255} onChange={(e) => set("title", e.target.value)} placeholder="SAT Math Mock #4" /></Field>
        <Field label="Tavsif"><textarea rows={2} className={inputCls} value={v.description} maxLength={3000} onChange={(e) => set("description", e.target.value)} /></Field>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Fan"><input className={inputCls} value={v.subject ?? ""} maxLength={64} onChange={(e) => set("subject", e.target.value)} /></Field>
          <Field label="Qiyinlik">
            <select className={inputCls} value={v.difficulty} onChange={(e) => set("difficulty", e.target.value as TestConfig["difficulty"])}>
              <option value="easy">Oson</option><option value="medium">O&apos;rta</option><option value="hard">Qiyin</option>
            </select>
          </Field>
          <Field label="Davomiyligi (daqiqa)"><input type="number" min={1} max={480} disabled={lockStructure} className={inputCls} value={v.duration_minutes} onChange={(e) => set("duration_minutes", Number(e.target.value) || 1)} /></Field>
          <Field label="O'tish bali (%)"><input type="number" min={0} max={100} className={inputCls} value={v.passing_score} onChange={(e) => set("passing_score", Math.min(100, Math.max(0, Number(e.target.value) || 0)))} /></Field>
          <Field label="Urinishlar soni"><input type="number" min={1} max={20} className={inputCls} value={v.max_attempts} onChange={(e) => set("max_attempts", Math.min(20, Math.max(1, Number(e.target.value) || 1)))} /></Field>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Boshlanish vaqti" hint="Bo'sh qoldirsangiz, darhol ochiq"><input type="datetime-local" className={inputCls} value={toLocalInput(v.start_at)} onChange={(e) => set("start_at", fromLocalInput(e.target.value))} /></Field>
          <Field label="Tugash vaqti" hint="Shundan keyin test yopiladi"><input type="datetime-local" className={inputCls} value={toLocalInput(v.end_at)} onChange={(e) => set("end_at", fromLocalInput(e.target.value))} /></Field>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <Toggle label="Savollarni aralashtirish" checked={v.shuffle_questions} onChange={(x) => set("shuffle_questions", x)} />
          <Toggle label="Variantlarni aralashtirish" checked={v.shuffle_answers} onChange={(x) => set("shuffle_answers", x)} />
          <Toggle label="O'quvchiga natijani ko'rsatish" checked={v.show_results} onChange={(x) => set("show_results", x)} />
          <Toggle label="Javoblar tahlilini ko'rsatish" checked={v.review_answers} onChange={(x) => set("review_answers", x)} />
        </div>
      </section>

      <section className="space-y-4">
        <h2 className="text-lg font-bold text-ink">Savollar ({v.questions.length})</h2>
        {lockStructure && <p className="rounded-xl bg-card-hover p-3 text-sm text-muted">Urinishlar boshlangani uchun savollarni o&apos;zgartirib bo&apos;lmaydi.</p>}
        {v.questions.map((q, i) => (
          <fieldset key={i} disabled={lockStructure} className="card edu-pop space-y-3 p-5">
            <div className="flex items-center justify-between gap-3">
              <legend className="font-semibold text-ink">{i + 1}-savol</legend>
              <div className="flex items-center gap-2">
                <select aria-label="Savol turi" className="focusable rounded-lg border border-line bg-card px-2 py-1 text-sm text-ink" value={q.type} onChange={(e) => setQ(i, { type: e.target.value as "mcq" | "spr", answer: e.target.value === "mcq" ? "A" : "" })}>
                  <option value="mcq">Variantli</option><option value="spr">Qisqa javob</option>
                </select>
                {v.questions.length > 1 && <button type="button" aria-label={`${i + 1}-savolni o'chirish`} className="focusable rounded-lg p-1.5 text-red-500 hover:bg-card-hover" onClick={() => { setFlags({}); set("questions", v.questions.filter((_, j) => j !== i)); }}><Trash2 className="h-4 w-4" /></button>}
              </div>
            </div>
            {flags[i] && <p role="note" className="rounded-lg bg-amber-500/10 px-3 py-2 text-xs text-amber-700 dark:text-amber-300">⚠ {flags[i].join(" · ")}</p>}
            <textarea rows={2} aria-label="Savol matni" className={inputCls} value={q.prompt} maxLength={5000} onChange={(e) => setQ(i, { prompt: e.target.value })} placeholder="Savol matni" />
            {q.type === "mcq" ? (
              <div className="space-y-2">
                {Object.keys(q.options).map((key) => (
                  <div key={key} className="flex items-center gap-2">
                    <input type="radio" name={`ans-${i}`} aria-label={`${key} to'g'ri javob`} className="h-4 w-4 accent-[rgb(var(--primary))]" checked={q.answer === key} onChange={() => setQ(i, { answer: key })} />
                    <span className="w-5 text-sm font-semibold text-muted">{key}</span>
                    <input className={inputCls} aria-label={`${key} varianti`} value={q.options[key]} maxLength={500} onChange={(e) => setQ(i, { options: { ...q.options, [key]: e.target.value } })} />
                  </div>
                ))}
                <p className="text-xs text-muted">To&apos;g&apos;ri javobni doira bilan belgilang. Bo&apos;sh variantlar tashlab yuboriladi.</p>
              </div>
            ) : (
              <Field label="To'g'ri javob"><input className={inputCls} value={q.answer} maxLength={255} onChange={(e) => setQ(i, { answer: e.target.value })} /></Field>
            )}
            <textarea rows={1} aria-label="Tushuntirish" className={inputCls} value={q.explanation_uz ?? ""} maxLength={4000} onChange={(e) => setQ(i, { explanation_uz: e.target.value })} placeholder="Tushuntirish (ixtiyoriy)" />
          </fieldset>
        ))}
        {!lockStructure && v.questions.length < 200 && (
          <button type="button" className="btn-ghost focusable" onClick={() => set("questions", [...v.questions, emptyQuestion()])}><Plus className="h-4 w-4" /> Savol qo&apos;shish</button>
        )}
      </section>

      <div className="flex justify-end gap-2">
        <button type="button" className="btn-ghost focusable" onClick={onCancel}>Bekor qilish</button>
        <button type="submit" className="btn-primary focusable" disabled={busy}>{busy ? "Saqlanmoqda…" : submitLabel}</button>
      </div>
    </form>
  );
}
