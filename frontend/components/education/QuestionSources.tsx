"use client";

import { useState } from "react";
import { FileUp, Library, PenLine, Sparkles } from "lucide-react";
import { ErrorBox, Field, inputCls } from "@/components/education/ui";
import { eduApi, errorText, type BankQuestion, type QuestionDraft } from "@/lib/educationApi";
import { useAsync } from "@/lib/hooks/useAsync";

type Tab = "manual" | "file" | "ai" | "bank";
const TABS: { id: Tab; label: string; icon: typeof PenLine }[] = [
  { id: "manual", label: "Qo'lda", icon: PenLine },
  { id: "file", label: "PDF / DOCX", icon: FileUp },
  { id: "ai", label: "AI bilan", icon: Sparkles },
  { id: "bank", label: "Savollar banki", icon: Library },
];

/** Where the questions come from. Everything that is not typed by hand lands in
    the builder below as editable drafts: nothing is published automatically. */
export function QuestionSources({
  centerId,
  onAdd,
}: {
  centerId: string;
  onAdd: (questions: QuestionDraft[], flags: { index: number; reasons: string[] }[], note: string) => void;
}) {
  const [tab, setTab] = useState<Tab>("manual");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [topic, setTopic] = useState("");
  const [count, setCount] = useState(10);
  const [difficulty, setDifficulty] = useState("medium");
  const [q, setQ] = useState("");
  const [picked, setPicked] = useState<Record<string, BankQuestion>>({});
  const bank = useAsync(() => (tab === "bank" ? eduApi.bank(centerId, { q: q || undefined, limit: 20 }) : Promise.resolve(null)), [tab, q, centerId]);

  const run = async (fn: () => Promise<{ questions: QuestionDraft[]; flagged: { index: number; reasons: string[] }[] }>, note: string) => {
    setBusy(true);
    setError(null);
    try {
      const r = await fn();
      onAdd(r.questions, r.flagged, note.replace("{n}", String(r.questions.length)));
    } catch (e) {
      setError(errorText(e));
    }
    setBusy(false);
  };

  return (
    <section className="card mb-6 p-5">
      <div className="mb-4 flex flex-wrap gap-2" role="tablist" aria-label="Savollar manbasi">
        {TABS.map(({ id, label, icon: Icon }) => (
          <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => { setTab(id); setError(null); }} className={`focusable flex items-center gap-2 rounded-xl px-3.5 py-2 text-sm font-semibold transition-colors ${tab === id ? "bg-primary text-on-primary" : "bg-card-hover text-muted hover:text-ink"}`}>
            <Icon className="h-4 w-4" /> {label}
          </button>
        ))}
      </div>
      <ErrorBox message={error} />
      {tab === "manual" && <p className="text-sm text-muted">Savollarni pastdagi muharrirda o&apos;zingiz kiriting.</p>}
      {tab === "file" && (
        <div>
          <p className="mb-3 text-sm text-muted">Savollar «1.» yoki «1)» bilan raqamlangan, variantlar «A)» ko&apos;rinishida, javob esa «Javob: B» qatorida bo&apos;lsin. Natija muharrirga qoralama sifatida qo&apos;shiladi.</p>
          <label className={`btn-ghost focusable cursor-pointer ${busy ? "pointer-events-none opacity-60" : ""}`}>
            <FileUp className="h-4 w-4" /> {busy ? "O'qilmoqda…" : "Fayl tanlash"}
            <input type="file" accept=".pdf,.docx" className="sr-only" disabled={busy} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) run(() => eduApi.importTest(centerId, f), "Fayldan {n} ta savol o'qildi. Belgilanganlarini tekshiring."); }} />
          </label>
        </div>
      )}
      {tab === "ai" && (
        <div className="space-y-4">
          <Field label="Mavzu" hint="Masalan: Kvadrat tenglamalar, 9-sinf"><input className={inputCls} maxLength={300} value={topic} onChange={(e) => setTopic(e.target.value)} /></Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Savollar soni"><input type="number" min={1} max={30} className={inputCls} value={count} onChange={(e) => setCount(Math.min(30, Math.max(1, Number(e.target.value) || 1)))} /></Field>
            <Field label="Qiyinlik"><select className={inputCls} value={difficulty} onChange={(e) => setDifficulty(e.target.value)}><option value="easy">Oson</option><option value="medium">O&apos;rta</option><option value="hard">Qiyin</option></select></Field>
          </div>
          <button type="button" className="btn-primary focusable" disabled={busy || topic.trim().length < 3} onClick={() => run(() => eduApi.generate(centerId, { topic: topic.trim(), count, difficulty }), "AI {n} ta savol yozdi. Javoblarini albatta tekshiring.")}>
            <Sparkles className="h-4 w-4" /> {busy ? "Yozilmoqda…" : "Savollar yaratish"}
          </button>
        </div>
      )}
      {tab === "bank" && (
        <div>
          <input className={`${inputCls} mb-3 max-w-sm`} placeholder="Savol matni bo'yicha qidirish" aria-label="Qidirish" value={q} onChange={(e) => setQ(e.target.value)} />
          {bank.loading && !bank.data ? <div className="skeleton h-24" /> : bank.data && bank.data.items.length === 0 ? <p className="text-sm text-muted">Hech narsa topilmadi.</p> : (
            <ul className="max-h-72 divide-y divide-line overflow-y-auto rounded-xl border border-line">
              {bank.data?.items.map((b) => (
                <li key={b.id}>
                  <label className="flex cursor-pointer items-start gap-3 px-3.5 py-2.5 hover:bg-card-hover">
                    <input type="checkbox" className="mt-1 h-4 w-4 accent-[rgb(var(--primary))]" checked={!!picked[b.id]} onChange={() => setPicked((p) => { const n = { ...p }; if (n[b.id]) delete n[b.id]; else n[b.id] = b; return n; })} />
                    <span className="min-w-0 text-sm text-ink"><span className="line-clamp-2">{b.prompt}</span>{b.domain && <span className="text-xs text-muted">{b.domain}</span>}</span>
                  </label>
                </li>
              ))}
            </ul>
          )}
          <button type="button" className="btn-primary focusable mt-3" disabled={Object.keys(picked).length === 0} onClick={() => { const qs = Object.values(picked).map((b): QuestionDraft => ({ type: b.type, prompt: b.passage ? `${b.passage}\n\n${b.prompt}` : b.prompt, options: b.options, answer: b.answer, explanation_uz: b.explanation_uz })); onAdd(qs, [], `${qs.length} ta savol bankdan qo'shildi.`); setPicked({}); }}>
            Tanlanganlarni qo&apos;shish ({Object.keys(picked).length})
          </button>
        </div>
      )}
    </section>
  );
}
