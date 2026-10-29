"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { Field, inputClass, textareaClass } from "@/components/admin/AdminPage";
import { adminFetch, AdminApiError } from "@/lib/adminApi";
import { adminCategories, adminLanguages } from "@/lib/adminCatalogApi";
import { useAsync } from "@/lib/hooks/useAsync";
import type { AdminTest } from "@/types/catalog";

interface ModuleRow {
  id: string;
  section: string;
  stage: number;
  difficulty: string;
  duration_seconds: number;
}

interface QuestionRow {
  id: string;
  order: number;
  type: string;
  prompt: string;
  answer: string;
  correct_rate: number | null;
  attempts_count: number;
}

const STATUS_NEXT: Record<string, string | null> = {
  draft: "review",
  review: "published",
  published: null,
};

const STATUS_LABEL: Record<string, string> = {
  draft: "Qoralama",
  review: "Ko'rib chiqilmoqda",
  published: "Nashr qilingan",
};

export default function TestDetailPage() {
  const testId = useParams<{ id: string }>().id;

  const [test, setTest] = useState<AdminTest | null>(null);
  const [modules, setModules] = useState<ModuleRow[]>([]);
  const [questionsByModule, setQuestionsByModule] = useState<Record<string, QuestionRow[]>>({});
  const [error, setError] = useState<string | null>(null);

  const categories = useAsync(() => adminCategories.list(), []);
  const languages = useAsync(() => adminLanguages.list(), []);

  const load = useCallback(async () => {
    const [t, mods] = await Promise.all([
      adminFetch<AdminTest>(`/admin/tests/${testId}`),
      adminFetch<ModuleRow[]>(`/admin/tests/${testId}/modules`),
    ]);
    setTest(t);
    setModules(mods);

    const entries = await Promise.all(
      mods.map(
        async (m) =>
          [m.id, await adminFetch<QuestionRow[]>(`/admin/modules/${m.id}/questions`)] as const
      )
    );
    setQuestionsByModule(Object.fromEntries(entries));
  }, [testId]);

  useEffect(() => {
    load().catch((e: unknown) =>
      setError(e instanceof AdminApiError ? e.message : "Noma'lum xatolik")
    );
  }, [load]);

  function fail(e: unknown) {
    setError(e instanceof AdminApiError ? e.message : "Noma'lum xatolik");
  }

  async function patchTest(body: Record<string, unknown>) {
    setError(null);
    try {
      await adminFetch(`/admin/tests/${testId}`, { method: "PATCH", body: JSON.stringify(body) });
      await load();
    } catch (e) {
      fail(e);
    }
  }

  async function addModule(section: string, stage: number, difficulty: string, duration: number) {
    setError(null);
    try {
      await adminFetch(`/admin/tests/${testId}/modules`, {
        method: "POST",
        body: JSON.stringify({ section, stage, difficulty, duration_seconds: duration }),
      });
      await load();
    } catch (e) {
      fail(e);
    }
  }

  async function duplicate() {
    setError(null);
    try {
      const copy = await adminFetch<AdminTest>(`/admin/tests/${testId}/duplicate`, {
        method: "POST",
      });
      window.location.href = `/admin/tests/${copy.id}`;
    } catch (e) {
      fail(e);
    }
  }

  if (!test) {
    return error ? (
      <p className="text-rose-300">{error}</p>
    ) : (
      <p className="text-muted">Yuklanmoqda...</p>
    );
  }

  const next = STATUS_NEXT[test.status];
  const editable = test.status !== "published";

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold tracking-tight text-ink">{test.name}</h1>
        <div className="flex flex-wrap items-center gap-2">
          <span className="chip">{STATUS_LABEL[test.status] ?? test.status}</span>
          {next && (
            <button
              type="button"
              onClick={() => patchTest({ status: next })}
              className="btn-primary focusable h-9"
            >
              &quot;{STATUS_LABEL[next] ?? next}&quot;ga o&apos;tkazish
            </button>
          )}
          {test.status === "published" && (
            <button type="button" onClick={duplicate} className="btn-ghost focusable h-9">
              Nusxa olish
            </button>
          )}
        </div>
      </div>

      {error && (
        <p role="alert" className="mb-4 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-2.5 text-sm text-rose-300">
          {error}
        </p>
      )}

      <section className="card mb-6 p-5">
        <h2 className="mb-4 font-bold text-ink">Imtihon ma&apos;lumotlari</h2>
        <MetadataForm
          test={test}
          categories={(categories.data ?? []).map((c) => ({ id: c.id, name: c.name }))}
          languages={(languages.data ?? []).map((l) => ({ id: l.id, name: l.name }))}
          onSave={patchTest}
        />
      </section>

      {editable ? (
        <AddModuleForm onAdd={addModule} />
      ) : (
        <p className="card p-4 text-sm text-muted">
          Nashr qilingan test o&apos;zgartirilmaydi — tahrir qilish uchun nusxa oling.
        </p>
      )}

      <div className="mt-6 flex flex-col gap-6">
        {modules.map((m) => (
          <ModuleCard
            key={m.id}
            module={m}
            questions={questionsByModule[m.id] ?? []}
            editable={editable}
            onChanged={load}
          />
        ))}
        {modules.length === 0 && <p className="text-muted">Hali modul qo&apos;shilmagan.</p>}
      </div>
    </div>
  );
}

function MetadataForm({
  test,
  categories,
  languages,
  onSave,
}: {
  test: AdminTest;
  categories: { id: string; name: string }[];
  languages: { id: string; name: string }[];
  onSave: (body: Record<string, unknown>) => Promise<void>;
}) {
  const [form, setForm] = useState({
    name: test.name,
    category_id: test.category_id ?? "",
    language_id: test.language_id ?? "",
    level: test.level,
    description: test.description ?? "",
    instructions: test.instructions ?? "",
    price_type: test.price_type,
  });
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  return (
    <form
      className="grid gap-4 md:grid-cols-2 xl:grid-cols-3"
      onSubmit={async (e) => {
        e.preventDefault();
        setSaving(true);
        setSaved(false);
        await onSave({
          ...form,
          category_id: form.category_id || null,
          language_id: form.language_id || null,
          description: form.description || null,
          instructions: form.instructions || null,
        });
        setSaving(false);
        setSaved(true);
      }}
    >
      <Field label="Nomi">
        <input
          value={form.name}
          onChange={(e) => setForm({ ...form, name: e.target.value })}
          className={inputClass}
        />
      </Field>
      <Field label="Kategoriya" hint="Talaba kabinetida qaysi bo'limda ko'rinadi">
        <select
          value={form.category_id}
          onChange={(e) => setForm({ ...form, category_id: e.target.value })}
          className={inputClass}
        >
          <option value="">— yo&apos;q —</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Til">
        <select
          value={form.language_id}
          onChange={(e) => setForm({ ...form, language_id: e.target.value })}
          className={inputClass}
        >
          <option value="">— yo&apos;q —</option>
          {languages.map((l) => (
            <option key={l.id} value={l.id}>
              {l.name}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Daraja">
        <select
          value={form.level}
          onChange={(e) => setForm({ ...form, level: e.target.value })}
          className={inputClass}
        >
          <option value="easy">Oson</option>
          <option value="medium">O&apos;rta</option>
          <option value="hard">Qiyin</option>
        </select>
      </Field>
      <Field label="Narx turi">
        <select
          value={form.price_type}
          onChange={(e) => setForm({ ...form, price_type: e.target.value })}
          className={inputClass}
        >
          <option value="free">Bepul</option>
          <option value="paid">Pullik</option>
        </select>
      </Field>
      <div className="md:col-span-2 xl:col-span-3 grid gap-4 md:grid-cols-2">
        <Field label="Tavsif">
          <textarea
            value={form.description}
            onChange={(e) => setForm({ ...form, description: e.target.value })}
            className={textareaClass}
          />
        </Field>
        <Field label="Ko'rsatmalar" hint="Test boshlanishidan oldin ko'rsatiladi">
          <textarea
            value={form.instructions}
            onChange={(e) => setForm({ ...form, instructions: e.target.value })}
            className={textareaClass}
          />
        </Field>
      </div>
      <div className="flex items-center gap-3">
        <button type="submit" disabled={saving} className="btn-primary focusable">
          {saving ? "Saqlanmoqda..." : "Saqlash"}
        </button>
        {saved && <span className="text-sm text-primary">Saqlandi</span>}
      </div>
    </form>
  );
}

function AddModuleForm({
  onAdd,
}: {
  onAdd: (section: string, stage: number, difficulty: string, duration: number) => Promise<void>;
}) {
  const [section, setSection] = useState("rw");
  const [stage, setStage] = useState(1);
  const [difficulty, setDifficulty] = useState("base");
  const [duration, setDuration] = useState(1920);

  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        await onAdd(section, stage, difficulty, duration);
      }}
      className="card flex flex-wrap items-end gap-3 p-5"
    >
      <Field label="Bo'lim">
        <select
          value={section}
          onChange={(e) => setSection(e.target.value)}
          className={inputClass}
        >
          <option value="rw">R&amp;W</option>
          <option value="math">Math</option>
        </select>
      </Field>
      <Field label="Bosqich">
        <select
          value={stage}
          onChange={(e) => setStage(Number(e.target.value))}
          className={inputClass}
        >
          <option value={1}>1</option>
          <option value={2}>2</option>
        </select>
      </Field>
      <Field label="Qiyinlik">
        <select
          value={difficulty}
          onChange={(e) => setDifficulty(e.target.value)}
          className={inputClass}
        >
          <option value="base">base</option>
          <option value="easy">easy</option>
          <option value="hard">hard</option>
        </select>
      </Field>
      <Field label="Vaqt (soniya)">
        <input
          type="number"
          value={duration}
          onChange={(e) => setDuration(Number(e.target.value))}
          className={`${inputClass} w-32`}
        />
      </Field>
      <button type="submit" className="btn-primary focusable">
        Modul qo&apos;shish
      </button>
    </form>
  );
}

function ModuleCard({
  module,
  questions,
  editable,
  onChanged,
}: {
  module: ModuleRow;
  questions: QuestionRow[];
  editable: boolean;
  onChanged: () => Promise<void>;
}) {
  const [type, setType] = useState<"mcq" | "spr">("mcq");
  const [prompt, setPrompt] = useState("");
  const [answer, setAnswer] = useState("A");
  const [optionsText, setOptionsText] = useState("A:,B:,C:,D:");
  const [explanation, setExplanation] = useState("");
  const [domain, setDomain] = useState("");
  const [error, setError] = useState<string | null>(null);

  async function addQuestion(e: FormEvent) {
    e.preventDefault();
    if (!prompt.trim() || !answer.trim()) return;
    setError(null);

    // MCQ options are typed as "A:text,B:text,..."; an SPR question has none.
    const options: Record<string, string> = {};
    if (type === "mcq") {
      optionsText.split(",").forEach((pair) => {
        const [key, ...rest] = pair.split(":");
        if (key.trim()) options[key.trim()] = rest.join(":").trim();
      });
    }

    try {
      await adminFetch(`/admin/modules/${module.id}/questions`, {
        method: "POST",
        body: JSON.stringify({
          order: questions.length + 1,
          type,
          prompt,
          options,
          answer,
          domain: domain || null,
          explanation_uz: explanation || null,
        }),
      });
      setPrompt("");
      setExplanation("");
      await onChanged();
    } catch (e) {
      setError(e instanceof AdminApiError ? e.message : "Savol qo'shilmadi");
    }
  }

  return (
    <section className="card p-5">
      <h3 className="mb-3 font-bold text-ink">
        {module.section.toUpperCase()} — {module.stage}-bosqich ({module.difficulty}),{" "}
        {Math.round(module.duration_seconds / 60)} daq
      </h3>

      <div className="overflow-x-auto">
        <table className="mb-4 w-full min-w-[560px] text-sm">
          <thead>
            <tr className="border-b border-line text-left text-xs uppercase tracking-wide text-muted">
              <th scope="col" className="py-2 pr-3 font-semibold">#</th>
              <th scope="col" className="py-2 pr-3 font-semibold">Savol</th>
              <th scope="col" className="py-2 pr-3 font-semibold">Tur</th>
              <th scope="col" className="py-2 pr-3 font-semibold">Javob</th>
              <th scope="col" className="py-2 pr-3 font-semibold">To&apos;g&apos;ri %</th>
              <th scope="col" className="py-2 font-semibold">Urinishlar</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {questions.map((q) => (
              <tr key={q.id}>
                <td className="py-2 pr-3 text-muted">{q.order}</td>
                <td className="max-w-md truncate py-2 pr-3 text-ink">{q.prompt}</td>
                <td className="py-2 pr-3 text-muted">{q.type}</td>
                <td className="py-2 pr-3 text-muted">{q.answer}</td>
                <td className="py-2 pr-3 text-muted">
                  {q.correct_rate !== null ? `${Math.round(q.correct_rate * 100)}%` : "—"}
                </td>
                <td className="py-2 text-muted">{q.attempts_count}</td>
              </tr>
            ))}
            {questions.length === 0 && (
              <tr>
                <td colSpan={6} className="py-4 text-center text-muted">
                  Hali savol yo&apos;q
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {editable && (
        <form onSubmit={addQuestion} className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
          <Field label="Tur">
            <select
              value={type}
              onChange={(e) => {
                const next = e.target.value as "mcq" | "spr";
                setType(next);
                setAnswer(next === "mcq" ? "A" : "");
              }}
              className={inputClass}
            >
              <option value="mcq">Variantli (MCQ)</option>
              <option value="spr">Javob yoziladi (SPR)</option>
            </select>
          </Field>
          <Field label="Javob">
            {type === "mcq" ? (
              <select
                value={answer}
                onChange={(e) => setAnswer(e.target.value)}
                className={inputClass}
              >
                {["A", "B", "C", "D"].map((o) => (
                  <option key={o} value={o}>
                    {o}
                  </option>
                ))}
              </select>
            ) : (
              <input
                value={answer}
                onChange={(e) => setAnswer(e.target.value)}
                placeholder="masalan 5/2"
                className={inputClass}
              />
            )}
          </Field>
          <Field label="Domen (ixtiyoriy)">
            <input
              value={domain}
              onChange={(e) => setDomain(e.target.value)}
              placeholder="algebra"
              className={inputClass}
            />
          </Field>
          {type === "mcq" && (
            <Field label="Variantlar" hint="A:matn,B:matn,C:matn,D:matn">
              <input
                value={optionsText}
                onChange={(e) => setOptionsText(e.target.value)}
                className={inputClass}
              />
            </Field>
          )}
          <div className="md:col-span-2 xl:col-span-2">
            <Field label="Savol matni">
              <textarea
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                className={textareaClass}
              />
            </Field>
          </div>
          <div className="md:col-span-2">
            <Field label="O'zbekcha tushuntirish">
              <textarea
                value={explanation}
                onChange={(e) => setExplanation(e.target.value)}
                className={textareaClass}
              />
            </Field>
          </div>
          <div className="flex items-end md:col-span-2 xl:col-span-4">
            <button type="submit" className="btn-primary focusable">
              Savol qo&apos;shish
            </button>
          </div>
          {error && (
            <p role="alert" className="md:col-span-2 xl:col-span-4 text-sm text-rose-300">
              {error}
            </p>
          )}
        </form>
      )}
    </section>
  );
}
