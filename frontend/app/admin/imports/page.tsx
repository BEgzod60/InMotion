"use client";

import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { FileUp, PenLine, Sparkles, Wand2 } from "lucide-react";
import { adminCategories } from "@/lib/adminCatalogApi";
import { useAsync } from "@/lib/hooks/useAsync";
import { AdminPage, Field, inputClass, StatusBadge, STATUS_LABEL, tdClass, thClass } from "@/components/admin/AdminPage";
import { adminFetch, adminUpload, AdminApiError } from "@/lib/adminApi";

interface TestRow {
  id: string;
  name: string;
  status: string;
  category_id: string | null;
}

interface ModuleRow {
  id: string;
  section: string;
  stage: number;
  difficulty: string;
}

interface ImportRow {
  id: string;
  test_id: string;
  module_id: string | null;
  original_filename: string;
  status: string;
  created_at: string;
}

export default function AdminImportsPage() {
  const router = useRouter();
  const [tests, setTests] = useState<TestRow[]>([]);
  const [modules, setModules] = useState<ModuleRow[]>([]);
  const categories = useAsync(() => adminCategories.list(), []);
  const [categoryId, setCategoryId] = useState("");
  const [testId, setTestId] = useState("");
  const [moduleId, setModuleId] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [imports, setImports] = useState<ImportRow[]>([]);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    adminFetch<TestRow[]>("/admin/tests").then(setTests).catch(() => undefined);
    adminFetch<ImportRow[]>("/admin/imports").then(setImports).catch(() => undefined);
  }, []);

  const sectionTests = tests.filter((t) => t.category_id === categoryId);

  // Changing the section invalidates the chosen test (it belongs to another one).
  useEffect(() => setTestId(""), [categoryId]);

  useEffect(() => {
    if (!testId) {
      setModules([]);
      setModuleId("");
      return;
    }
    adminFetch<ModuleRow[]>(`/admin/tests/${testId}/modules`)
      .then((mods) => {
        setModules(mods);
        setModuleId(mods[0]?.id ?? "");
      })
      .catch(() => undefined);
  }, [testId]);

  async function upload(e: FormEvent) {
    e.preventDefault();
    if (!testId || !file) {
      setError("Bo'lim, test va faylni tanlang");
      return;
    }
    setUploading(true);
    setError(null);
    try {
      const form = new FormData();
      form.append("test_id", testId);
      if (moduleId) form.append("module_id", moduleId);
      form.append("file", file);
      const result = await adminUpload<{ id: string }>("/admin/imports", form);
      router.push(`/admin/imports/${result.id}`);
    } catch (e) {
      setError(e instanceof AdminApiError ? e.message : "Noma'lum xatolik");
    } finally {
      setUploading(false);
    }
  }

  return (
    <AdminPage
      icon="Sparkles"
      title="AI import"
      description="Bo'limni tanlang, so'ng savollarni PDF/Word fayldan yuklang yoki o'zingiz yozing. Yuklangan savollarni tasdiqlashdan oldin ko'rib, tahrirlay olasiz."
      error={error}
    >
      <section className="card mb-6 grid gap-5 p-6 md:grid-cols-3" aria-label="Qayerga qo'shamiz">
        <Field label="1. Bo'lim" hint="Masalan: IELTS, SAT">
          <select value={categoryId} onChange={(e) => setCategoryId(e.target.value)} className={inputClass}>
            <option value="">Bo&apos;limni tanlang</option>
            {(categories.data ?? []).map((c) => (
              <option key={c.id} value={c.id}>
                {c.parent_id ? "   " : ""}
                {c.name}
              </option>
            ))}
          </select>
        </Field>
        <Field
          label="2. Test"
          hint={categoryId && sectionTests.length === 0 ? "Bu bo'limda test yo'q — avval Imtihonlar'da yarating" : "Savollar shu testga qo'shiladi"}
        >
          <select
            value={testId}
            onChange={(e) => setTestId(e.target.value)}
            disabled={!categoryId || sectionTests.length === 0}
            className={inputClass}
          >
            <option value="">{categoryId ? "Testni tanlang" : "Avval bo'limni tanlang"}</option>
            {sectionTests.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name} ({STATUS_LABEL[t.status] ?? t.status})
              </option>
            ))}
          </select>
        </Field>
        <Field label="3. Modul" hint="Test ichidagi qism va bosqich">
          <select
            value={moduleId}
            onChange={(e) => setModuleId(e.target.value)}
            disabled={modules.length === 0}
            className={inputClass}
          >
            {modules.length === 0 && <option>Avval testni tanlang</option>}
            {modules.map((m) => (
              <option key={m.id} value={m.id}>
                {m.section.toUpperCase()} · {m.stage}-bosqich ({m.difficulty})
              </option>
            ))}
          </select>
        </Field>
      </section>

      <div className="mb-10 grid gap-5 lg:grid-cols-2">
        <form
          onSubmit={upload}
          className={`card neon-card acc-blue flex flex-col gap-4 p-6 ${testId ? "" : "opacity-60"}`}
        >
          <div className="flex items-center gap-3">
            <span className="neon-chip tint-blue flex h-12 w-12 items-center justify-center rounded-2xl">
              <FileUp className="h-6 w-6" aria-hidden />
            </span>
            <div>
              <h3 className="neon-title text-lg font-bold text-ink">Fayldan yuklash</h3>
              <p className="text-sm text-muted">PDF yoki Word. Keyin har bir savolni o&apos;zingiz ko&apos;rib chiqasiz.</p>
            </div>
          </div>
          <input
            type="file"
            accept=".docx,.pdf"
            disabled={!testId}
            aria-label="PDF yoki DOCX fayl"
            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
            className={`${inputClass} w-full min-w-0 cursor-pointer`}
          />
          <button type="submit" disabled={uploading || !testId || !file} className="btn-primary focusable h-11 gap-2 px-6 text-base">
            <FileUp className="h-5 w-5" aria-hidden />
            {uploading ? "O'qilmoqda…" : "Yuklash va tekshirishga o'tish"}
          </button>
          <p className="text-xs text-muted">Skaner qilingan (rasm) PDF o&apos;qilmaydi — matnli PDF yoki .docx kerak.</p>
        </form>

        <div className={`card neon-card acc-violet flex flex-col gap-4 p-6 ${testId ? "" : "opacity-60"}`}>
          <div className="flex items-center gap-3">
            <span className="neon-chip tint-violet flex h-12 w-12 items-center justify-center rounded-2xl">
              <PenLine className="h-6 w-6" aria-hidden />
            </span>
            <div>
              <h3 className="neon-title text-lg font-bold text-ink">O&apos;zim yozaman</h3>
              <p className="text-sm text-muted">
                Savolni qo&apos;lda kiriting. <Wand2 className="inline h-4 w-4 text-primary" aria-hidden /> AI matnni yaxshilab beradi.
              </p>
            </div>
          </div>
          {testId ? (
            <Link href={`/admin/tests/${testId}`} className="btn-primary focusable mt-auto h-11 gap-2 px-6 text-base">
              <PenLine className="h-5 w-5" aria-hidden />
              Savol yozishga o&apos;tish
            </Link>
          ) : (
            <span className="btn-ghost mt-auto h-11 cursor-not-allowed px-6 text-base opacity-70">
              Avval test tanlang
            </span>
          )}
        </div>
      </div>

      <h2 className="mb-4 flex items-center gap-2 text-lg font-bold text-ink">
        <Sparkles className="h-5 w-5 text-primary" aria-hidden /> Oldingi importlar
      </h2>
      <div className="card overflow-x-auto">
        <table className="w-full min-w-[520px]">
          <thead>
            <tr className="border-b border-line">
              <th scope="col" className={thClass}>Fayl</th>
              <th scope="col" className={thClass}>Holat</th>
              <th scope="col" className={thClass}>Sana</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {imports.map((imp) => (
              <tr key={imp.id} className="hover:bg-card-hover">
                <td className={tdClass}>
                  <Link href={`/admin/imports/${imp.id}`} className="focusable rounded font-semibold text-primary hover:underline">
                    {imp.original_filename}
                  </Link>
                </td>
                <td className={tdClass}>
                  <StatusBadge status={imp.status} />
                </td>
                <td className={`${tdClass} text-muted`}>{new Date(imp.created_at).toLocaleString("uz-UZ")}</td>
              </tr>
            ))}
            {imports.length === 0 && (
              <tr>
                <td colSpan={3} className={`${tdClass} text-center text-muted`}>
                  Hali import yo&apos;q
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </AdminPage>
  );
}
