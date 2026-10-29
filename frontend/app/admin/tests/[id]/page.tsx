"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { AlertCircle, CheckCircle2, Pencil, Plus, Trash2, X } from "lucide-react";
import { AdminPage, Field, inputClass, StatusBadge, tdClass, textareaClass, thClass } from "@/components/admin/AdminPage";
import { useConfirm, useToast } from "@/components/admin/AdminProviders";
import { QuestionForm, type QuestionValues } from "@/components/admin/QuestionForm";
import { Skeleton } from "@/components/ui/Skeleton";
import { adminFetch, errorMessage } from "@/lib/adminApi";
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
  type: "mcq" | "spr";
  passage: string | null;
  prompt: string;
  options: Record<string, string>;
  answer: string;
  domain: string | null;
  explanation_uz: string | null;
  correct_rate: number | null;
  attempts_count: number;
}

const SECTION_LABEL: Record<string, string> = { rw: "Reading & Writing", math: "Mathematics" };
const DIFFICULTY_LABEL: Record<string, string> = { base: "Asosiy", easy: "Oson", hard: "Qiyin" };

export default function TestDetailPage() {
  const testId = useParams<{ id: string }>().id;
  const router = useRouter();
  const toast = useToast();
  const confirm = useConfirm();

  const [test, setTest] = useState<AdminTest | null>(null);
  const [modules, setModules] = useState<ModuleRow[]>([]);
  const [questionsByModule, setQuestionsByModule] = useState<Record<string, QuestionRow[]>>({});
  const [loadError, setLoadError] = useState<string | null>(null);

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
        async (m) => [m.id, await adminFetch<QuestionRow[]>(`/admin/modules/${m.id}/questions`)] as const,
      ),
    );
    setQuestionsByModule(Object.fromEntries(entries));
  }, [testId]);

  useEffect(() => {
    load().catch((e: unknown) => setLoadError(errorMessage(e)));
  }, [load]);

  /** Runs an admin call, reloads, and reports the outcome. Returns whether it worked. */
  async function run(action: () => Promise<unknown>, success: string): Promise<boolean> {
    try {
      await action();
      await load();
      toast.success(success);
      return true;
    } catch (e) {
      toast.error(errorMessage(e));
      return false;
    }
  }

  const patchTest = (body: Record<string, unknown>, success: string) =>
    run(() => adminFetch(`/admin/tests/${testId}`, { method: "PATCH", body: JSON.stringify(body) }), success);

  async function changeStatus(status: string) {
    if (status === "published") {
      const ok = await confirm({
        title: "Imtihonni nashr qilamizmi?",
        message:
          "Nashr qilingach talabalar uni ko'radi va ishlay boshlaydi. Savollarni o'zgartirib bo'lmaydi (faqat nusxa olish mumkin).",
        confirmLabel: "Nashr qilish",
      });
      if (!ok) return;
    }
    if (status === "archived") {
      const ok = await confirm({
        title: "Arxivga olamizmi?",
        message: "Imtihon talabalar saytidan yo'qoladi. Keyin uni qayta nashr qilishingiz mumkin.",
        confirmLabel: "Arxivga olish",
      });
      if (!ok) return;
    }
    const messages: Record<string, string> = {
      review: "Ko'rib chiqishga yuborildi.",
      draft: "Qoralamaga qaytarildi.",
      published: "Imtihon nashr qilindi.",
      archived: "Imtihon arxivga olindi.",
    };
    await patchTest({ status }, messages[status] ?? "Holat o'zgardi.");
  }

  async function duplicate() {
    try {
      const copy = await adminFetch<AdminTest>(`/admin/tests/${testId}/duplicate`, { method: "POST" });
      toast.success("Nusxa yaratildi.");
      router.push(`/admin/tests/${copy.id}`);
    } catch (e) {
      toast.error(errorMessage(e));
    }
  }

  if (!test) {
    return loadError ? (
      <AdminPage icon="ClipboardList" title="Imtihon" error={loadError} crumbs={[{ label: "Imtihonlar", href: "/admin/tests" }]}>
        <></>
      </AdminPage>
    ) : (
      <Skeleton className="mx-auto h-96 w-full max-w-[1200px] rounded-3xl" />
    );
  }

  const editable = test.status === "draft" || test.status === "review";
  const questionTotal = Object.values(questionsByModule).reduce((sum, list) => sum + list.length, 0);
  const checks = [
    { ok: modules.length > 0, text: "Kamida bitta modul qo'shilgan" },
    { ok: questionTotal > 0, text: `Savollar bor (${questionTotal} ta)` },
    { ok: !!test.category_id, text: "Yo'nalish tanlangan (aks holda talaba topa olmaydi)" },
  ];
  const ready = checks.every((c) => c.ok);

  const actions = (
    <>
      <StatusBadge status={test.status} />
      {test.status === "draft" && (
        <button type="button" onClick={() => changeStatus("review")} className="btn-primary focusable h-11 px-5 text-base">
          Ko&apos;rib chiqishga yuborish
        </button>
      )}
      {test.status === "review" && (
        <>
          <button type="button" onClick={() => changeStatus("draft")} className="btn-ghost focusable h-11 px-5 text-base">
            Qoralamaga qaytarish
          </button>
          <button
            type="button"
            onClick={() => changeStatus("published")}
            disabled={!ready}
            title={ready ? undefined : "Avval pastdagi shartlarni bajaring"}
            className="btn-primary focusable h-11 px-5 text-base"
          >
            Nashr qilish
          </button>
        </>
      )}
      {test.status === "published" && (
        <button type="button" onClick={() => changeStatus("archived")} className="btn-ghost focusable h-11 px-5 text-base">
          Arxivga olish
        </button>
      )}
      {test.status === "archived" && (
        <button type="button" onClick={() => changeStatus("published")} className="btn-primary focusable h-11 px-5 text-base">
          Qayta nashr qilish
        </button>
      )}
      {!editable && (
        <button type="button" onClick={duplicate} className="btn-ghost focusable h-11 px-5 text-base">
          Nusxa olish
        </button>
      )}
    </>
  );

  return (
    <AdminPage
      icon="ClipboardList"
      title={test.name}
      crumbs={[{ label: "Imtihonlar", href: "/admin/tests" }]}
      actions={actions}
    >
      {!editable && (
        <p className="mb-6 rounded-2xl border border-line bg-card px-5 py-4 text-base text-muted">
          Nashr qilingan yoki arxivdagi imtihonning savollari o&apos;zgartirilmaydi, chunki talabalar uni ishlayotgan
          bo&apos;lishi mumkin. Tahrirlash uchun <strong className="text-ink">&quot;Nusxa olish&quot;</strong> tugmasini bosing.
        </p>
      )}

      {test.status !== "published" && test.status !== "archived" && (
        <section className="card mb-8 p-6" aria-label="Nashrga tayyorlik">
          <h2 className="mb-4 text-lg font-bold text-ink">Nashrga tayyormi?</h2>
          <ul className="space-y-2.5">
            {checks.map((c) => (
              <li key={c.text} className="flex items-center gap-3 text-base">
                {c.ok ? (
                  <CheckCircle2 className="h-5 w-5 shrink-0 text-[#0E9F6E]" aria-hidden />
                ) : (
                  <AlertCircle className="h-5 w-5 shrink-0 text-[#F5B731]" aria-hidden />
                )}
                <span className={c.ok ? "text-ink" : "text-muted"}>{c.text}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="card mb-8 p-6">
        <h2 className="mb-5 text-lg font-bold text-ink">Imtihon ma&apos;lumotlari</h2>
        <MetadataForm
          test={test}
          categories={(categories.data ?? []).map((c) => ({ id: c.id, name: `${c.parent_id ? "— " : ""}${c.name}` }))}
          languages={(languages.data ?? []).map((l) => ({ id: l.id, name: l.name }))}
          onSave={(body) => patchTest(body, "Ma'lumotlar saqlandi.")}
        />
      </section>

      {editable && (
        <AddModuleForm
          onAdd={(section, stage, difficulty, minutes) =>
            run(
              () =>
                adminFetch(`/admin/tests/${testId}/modules`, {
                  method: "POST",
                  body: JSON.stringify({ section, stage, difficulty, duration_seconds: minutes * 60 }),
                }),
              "Modul qo'shildi.",
            )
          }
        />
      )}

      <div className="mt-8 flex flex-col gap-8">
        {modules.map((m) => (
          <ModuleCard
            key={m.id}
            module={m}
            questions={questionsByModule[m.id] ?? []}
            editable={editable}
            run={run}
          />
        ))}
        {modules.length === 0 && (
          <p className="rounded-2xl border border-dashed border-line p-8 text-center text-base text-muted">
            Hali modul qo&apos;shilmagan. {editable ? "Yuqoridagi shaklda birinchi modulni qo'shing." : ""}
          </p>
        )}
      </div>
    </AdminPage>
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
  onSave: (body: Record<string, unknown>) => Promise<boolean>;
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

  async function submit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    // The parent reports success or failure with a toast; "Saqlandi" is not
    // claimed here, so a rejected save can no longer look like a good one.
    await onSave({
      ...form,
      category_id: form.category_id || null,
      language_id: form.language_id || null,
      description: form.description || null,
      instructions: form.instructions || null,
    });
    setSaving(false);
  }

  return (
    <form className="grid gap-5 md:grid-cols-2 xl:grid-cols-3" onSubmit={submit}>
      <Field label="Nomi">
        <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className={inputClass} required />
      </Field>
      <Field label="Yo'nalish" hint="Talaba kabinetida qaysi bo'limda ko'rinadi">
        <select value={form.category_id} onChange={(e) => setForm({ ...form, category_id: e.target.value })} className={inputClass}>
          <option value="">— yo&apos;q —</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Til">
        <select value={form.language_id} onChange={(e) => setForm({ ...form, language_id: e.target.value })} className={inputClass}>
          <option value="">— yo&apos;q —</option>
          {languages.map((l) => (
            <option key={l.id} value={l.id}>
              {l.name}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Daraja">
        <select value={form.level} onChange={(e) => setForm({ ...form, level: e.target.value })} className={inputClass}>
          <option value="easy">Oson</option>
          <option value="medium">O&apos;rta</option>
          <option value="hard">Qiyin</option>
        </select>
      </Field>
      <Field label="Narx turi">
        <select value={form.price_type} onChange={(e) => setForm({ ...form, price_type: e.target.value })} className={inputClass}>
          <option value="free">Bepul</option>
          <option value="paid">Pullik</option>
        </select>
      </Field>
      <div className="grid gap-5 md:col-span-2 md:grid-cols-2 xl:col-span-3">
        <Field label="Tavsif" hint="Imtihon kartasida ko'rinadi">
          <textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className={textareaClass} />
        </Field>
        <Field label="Ko'rsatmalar" hint="Test boshlanishidan oldin ko'rsatiladi">
          <textarea value={form.instructions} onChange={(e) => setForm({ ...form, instructions: e.target.value })} className={textareaClass} />
        </Field>
      </div>
      <div>
        <button type="submit" disabled={saving} className="btn-primary focusable h-11 px-6 text-base">
          {saving ? "Saqlanmoqda…" : "Saqlash"}
        </button>
      </div>
    </form>
  );
}

function AddModuleForm({
  onAdd,
}: {
  onAdd: (section: string, stage: number, difficulty: string, minutes: number) => Promise<boolean>;
}) {
  const [section, setSection] = useState("rw");
  const [stage, setStage] = useState(1);
  const [difficulty, setDifficulty] = useState("base");
  const [minutes, setMinutes] = useState(32);

  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        await onAdd(section, stage, difficulty, minutes);
      }}
      className="card flex flex-wrap items-end gap-5 p-6"
      aria-label="Modul qo'shish"
    >
      <Field label="Bo'lim">
        <select value={section} onChange={(e) => setSection(e.target.value)} className={inputClass}>
          <option value="rw">Reading &amp; Writing</option>
          <option value="math">Mathematics</option>
        </select>
      </Field>
      <Field label="Bosqich">
        <select value={stage} onChange={(e) => setStage(Number(e.target.value))} className={inputClass}>
          <option value={1}>1-bosqich</option>
          <option value={2}>2-bosqich</option>
        </select>
      </Field>
      <Field label="Qiyinlik" hint="2-bosqichda Oson/Qiyin tanlanadi">
        <select value={difficulty} onChange={(e) => setDifficulty(e.target.value)} className={inputClass}>
          <option value="base">Asosiy</option>
          <option value="easy">Oson</option>
          <option value="hard">Qiyin</option>
        </select>
      </Field>
      <Field label="Vaqt (daqiqa)">
        <input
          type="number"
          min={1}
          value={minutes}
          onChange={(e) => setMinutes(Number(e.target.value))}
          className={`${inputClass} w-32`}
        />
      </Field>
      <button type="submit" className="btn-primary focusable h-11 gap-2 px-6 text-base">
        <Plus className="h-5 w-5" aria-hidden />
        Modul qo&apos;shish
      </button>
    </form>
  );
}

function toValues(q: QuestionRow): QuestionValues {
  return {
    type: q.type,
    passage: q.passage ?? "",
    prompt: q.prompt,
    options: { A: "", B: "", C: "", D: "", ...q.options },
    answer: q.answer,
    domain: q.domain ?? "",
    explanation: q.explanation_uz ?? "",
  };
}

function ModuleCard({
  module,
  questions,
  editable,
  run,
}: {
  module: ModuleRow;
  questions: QuestionRow[];
  editable: boolean;
  run: (action: () => Promise<unknown>, success: string) => Promise<boolean>;
}) {
  const confirm = useConfirm();
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<QuestionRow | null>(null);

  const nextOrder = questions.reduce((max, q) => Math.max(max, q.order), 0) + 1;

  async function remove(q: QuestionRow) {
    const ok = await confirm({
      title: `${q.order}-savolni o'chiramizmi?`,
      message: "Bu amalni qaytarib bo'lmaydi.",
      confirmLabel: "O'chirish",
      danger: true,
    });
    if (!ok) return;
    await run(() => adminFetch(`/admin/questions/${q.id}`, { method: "DELETE" }), "Savol o'chirildi.");
  }

  return (
    <section className="card p-6">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <h3 className="text-xl font-bold text-ink">
          {SECTION_LABEL[module.section] ?? module.section} · {module.stage}-bosqich
          <span className="ml-3 text-base font-medium text-muted">
            {DIFFICULTY_LABEL[module.difficulty] ?? module.difficulty} · {Math.round(module.duration_seconds / 60)} daqiqa ·{" "}
            {questions.length} ta savol
          </span>
        </h3>
        {editable && !adding && (
          <button type="button" onClick={() => setAdding(true)} className="btn-primary focusable h-11 gap-2 px-5 text-base">
            <Plus className="h-5 w-5" aria-hidden />
            Savol qo&apos;shish
          </button>
        )}
      </div>

      <div className="overflow-x-auto rounded-2xl border border-line">
        <table className="w-full min-w-[640px]">
          <thead>
            <tr className="border-b border-line">
              <th scope="col" className={thClass}>#</th>
              <th scope="col" className={thClass}>Savol</th>
              <th scope="col" className={thClass}>Javob</th>
              <th scope="col" className={thClass}>To&apos;g&apos;ri %</th>
              {editable && <th scope="col" className={`${thClass} text-right`}>Amallar</th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {questions.map((q) => (
              <tr key={q.id} className="hover:bg-card-hover">
                <td className={`${tdClass} text-muted`}>{q.order}</td>
                <td className={`${tdClass} max-w-md`}>
                  <p className="line-clamp-2 text-ink">{q.prompt}</p>
                  <p className="text-sm text-muted">{q.type === "mcq" ? "Variantli" : "Javob yoziladi"}</p>
                </td>
                <td className={`${tdClass} font-semibold text-ink`}>{q.answer}</td>
                <td className={`${tdClass} text-muted`}>
                  {q.correct_rate !== null ? `${Math.round(q.correct_rate * 100)}%` : "—"}
                </td>
                {editable && (
                  <td className={`${tdClass} text-right`}>
                    <button
                      type="button"
                      onClick={() => setEditing(q)}
                      className="focusable rounded-lg p-2.5 text-muted hover:bg-card hover:text-primary"
                      aria-label={`${q.order}-savolni tahrirlash`}
                    >
                      <Pencil className="h-5 w-5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => remove(q)}
                      className="focusable rounded-lg p-2.5 text-rose-500 hover:bg-rose-500/10"
                      aria-label={`${q.order}-savolni o'chirish`}
                    >
                      <Trash2 className="h-5 w-5" />
                    </button>
                  </td>
                )}
              </tr>
            ))}
            {questions.length === 0 && (
              <tr>
                <td colSpan={editable ? 5 : 4} className="px-5 py-8 text-center text-base text-muted">
                  Hali savol yo&apos;q.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {adding && (
        <div className="mt-6 rounded-2xl border border-primary/30 bg-primary-tint/40 p-6">
          <h4 className="mb-5 text-lg font-bold text-ink">Yangi savol</h4>
          <QuestionForm
            submitLabel="Savolni qo'shish"
            onCancel={() => setAdding(false)}
            onSubmit={async (body) => {
              const ok = await run(
                () =>
                  adminFetch(`/admin/modules/${module.id}/questions`, {
                    method: "POST",
                    body: JSON.stringify({ ...body, order: nextOrder }),
                  }),
                "Savol qo'shildi.",
              );
              // Stay open on failure so nothing typed is lost.
              if (ok) setAdding(false);
            }}
          />
        </div>
      )}

      {editing && (
        <div
          className="fixed inset-0 z-[110] flex items-start justify-center overflow-y-auto bg-navy/60 p-4 backdrop-blur-sm sm:p-10"
          onClick={(e) => e.target === e.currentTarget && setEditing(null)}
        >
          <div role="dialog" aria-modal="true" aria-label="Savolni tahrirlash" className="w-full max-w-3xl animate-fade-up rounded-3xl bg-card p-7 shadow-2xl">
            <div className="mb-6 flex items-center justify-between">
              <h4 className="text-xl font-bold text-ink">{editing.order}-savolni tahrirlash</h4>
              <button type="button" onClick={() => setEditing(null)} aria-label="Yopish" className="focusable rounded-lg p-2 text-muted hover:text-ink">
                <X className="h-5 w-5" />
              </button>
            </div>
            <QuestionForm
              key={editing.id}
              initial={toValues(editing)}
              submitLabel="Saqlash"
              onCancel={() => setEditing(null)}
              onSubmit={async (body) => {
                const ok = await run(
                  () => adminFetch(`/admin/questions/${editing.id}`, { method: "PATCH", body: JSON.stringify(body) }),
                  "Savol saqlandi.",
                );
                if (ok) setEditing(null);
              }}
            />
          </div>
        </div>
      )}
    </section>
  );
}
