"use client";

import { FormEvent, useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Camera, FileUp, Image, PenLine, Sparkles, Upload, Wand2, X } from "lucide-react";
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

const ACCEPT = ".docx,.pdf,.txt,.md,.jpg,.jpeg,.png,.webp,.gif,.bmp,.heic,.heif";

function isAcceptedFile(file: File): boolean {
  const name = file.name.toLowerCase();
  const exts = ACCEPT.split(",");
  return exts.some((ext) => name.endsWith(ext));
}

function FileIcon({ name }: { name: string }) {
  const ext = name.split(".").pop()?.toLowerCase() ?? "";
  if (["jpg", "jpeg", "png", "webp", "gif", "bmp", "heic", "heif"].includes(ext))
    return <Image className="h-8 w-8 text-emerald-500" />;
  if (ext === "pdf") return <FileUp className="h-8 w-8 text-rose-500" />;
  if (ext === "docx") return <FileUp className="h-8 w-8 text-blue-500" />;
  return <FileUp className="h-8 w-8 text-muted" />;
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
  const [preview, setPreview] = useState<string | null>(null);
  const [imports, setImports] = useState<ImportRow[]>([]);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Drag-and-drop state
  const [dragging, setDragging] = useState(false);
  const dragCounter = useRef(0);
  const fileRef = useRef<HTMLInputElement>(null);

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

  const handleFile = useCallback((f: File) => {
    if (!isAcceptedFile(f)) {
      setError("Qabul qilinadigan formatlar: PDF, Word, TXT, rasm (JPG, PNG, WebP, GIF)");
      return;
    }
    setError(null);
    setFile(f);
    if (f.type.startsWith("image/")) {
      setPreview(URL.createObjectURL(f));
    } else {
      setPreview(null);
    }
  }, []);

  const handleDragEnter = (e: React.DragEvent) => { e.preventDefault(); e.stopPropagation(); dragCounter.current++; setDragging(true); };
  const handleDragLeave = (e: React.DragEvent) => { e.preventDefault(); e.stopPropagation(); dragCounter.current--; if (dragCounter.current === 0) setDragging(false); };
  const handleDragOver = (e: React.DragEvent) => { e.preventDefault(); e.stopPropagation(); };
  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault(); e.stopPropagation(); setDragging(false); dragCounter.current = 0;
    const files = e.dataTransfer.files;
    if (files.length > 0) handleFile(files[0]);
  };

  const formatSize = (bytes: number) => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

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
      description="Bo'limni tanlang, so'ng savollarni PDF, Word, matn yoki rasm fayldan yuklang. AI har qanday formatni o'qiy oladi."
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
              <Upload className="h-6 w-6" aria-hidden />
            </span>
            <div>
              <h3 className="neon-title text-lg font-bold text-ink">Fayldan yuklash</h3>
              <p className="text-sm text-muted">
                PDF, Word, matn yoki <span className="font-medium text-emerald-600 dark:text-emerald-400">rasm</span>. AI o&apos;qib chiqadi.
              </p>
            </div>
          </div>

          {/* Drag and drop zone */}
          <div
            onDragEnter={handleDragEnter}
            onDragLeave={handleDragLeave}
            onDragOver={handleDragOver}
            onDrop={handleDrop}
            onClick={() => testId && !uploading && fileRef.current?.click()}
            className={`group relative cursor-pointer rounded-2xl border-2 border-dashed p-5 text-center transition-all duration-300 ${
              dragging
                ? "border-primary bg-primary/10 shadow-[0_0_20px_rgb(var(--primary)/0.2)]"
                : file
                  ? "border-line bg-card-hover"
                  : "border-line hover:border-primary/50 hover:bg-card-hover"
            } ${!testId || uploading ? "pointer-events-none" : ""}`}
          >
            <input
              ref={fileRef}
              type="file"
              accept={ACCEPT}
              disabled={!testId}
              className="sr-only"
              onChange={(e) => {
                const f = e.target.files?.[0];
                e.target.value = "";
                if (f) handleFile(f);
              }}
            />
            {!file ? (
              <div className="space-y-2">
                <Upload className="mx-auto h-8 w-8 text-primary/60 transition-transform group-hover:scale-110" />
                <p className="text-sm font-medium text-ink">
                  {dragging ? "Faylni shu yerga tashlang" : "Faylni tashlang yoki bosing"}
                </p>
                <div className="flex flex-wrap justify-center gap-1.5">
                  {[
                    { label: "PDF", color: "bg-rose-500/10 text-rose-600 dark:text-rose-400" },
                    { label: "Word", color: "bg-blue-500/10 text-blue-600 dark:text-blue-400" },
                    { label: "TXT", color: "bg-slate-500/10 text-slate-600 dark:text-slate-400" },
                    { label: "Rasm", color: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400" },
                  ].map(({ label, color }) => (
                    <span key={label} className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${color}`}>{label}</span>
                  ))}
                </div>
              </div>
            ) : (
              <div className="flex items-center gap-3" onClick={(e) => e.stopPropagation()}>
                {preview ? (
                  <div className="h-14 w-14 flex-shrink-0 overflow-hidden rounded-xl border border-line">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={preview} alt="Preview" className="h-full w-full object-cover" />
                  </div>
                ) : (
                  <FileIcon name={file.name} />
                )}
                <div className="min-w-0 flex-1 text-left">
                  <p className="truncate text-sm font-semibold text-ink">{file.name}</p>
                  <p className="text-xs text-muted">{formatSize(file.size)}</p>
                </div>
                <button
                  type="button"
                  onClick={(e) => { e.stopPropagation(); setFile(null); setPreview(null); }}
                  className="focusable rounded-lg p-1.5 text-muted hover:bg-card-hover hover:text-ink"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            )}
          </div>

          <button type="submit" disabled={uploading || !testId || !file} className="btn-primary focusable h-11 gap-2 px-6 text-base">
            {uploading ? (
              <>
                <span className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-on-primary/30 border-t-on-primary" />
                AI o&apos;qimoqda…
              </>
            ) : (
              <>
                <Sparkles className="h-5 w-5" aria-hidden />
                Yuklash va tekshirishga o&apos;tish
              </>
            )}
          </button>
          <p className="text-xs text-muted">
            <Camera className="mr-1 inline h-3.5 w-3.5" />
            Test rasmini suratga olib yuklang — AI o&apos;qib beradi. Skaner qilingan PDF ham qabul qilinadi.
          </p>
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
