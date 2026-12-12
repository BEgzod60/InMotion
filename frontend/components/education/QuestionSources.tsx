"use client";

import { useCallback, useRef, useState } from "react";
import { Camera, FileUp, Image, Library, PenLine, Sparkles, Upload, X } from "lucide-react";
import { ErrorBox, Field, inputCls } from "@/components/education/ui";
import { useLanguage } from "@/components/providers/LanguageProvider";
import type { MessageKey } from "@/lib/i18n/messages";
import { eduApi, errorText, type BankQuestion, type QuestionDraft } from "@/lib/educationApi";
import { useAsync } from "@/lib/hooks/useAsync";

type Tab = "file" | "manual" | "ai" | "bank";
const TABS: { id: Tab; label: MessageKey | null; icon: typeof PenLine; desc: string }[] = [
  { id: "file", label: null, icon: Upload, desc: "PDF, Word, rasm, matn" },
  { id: "manual", label: "edu.qs.manual", icon: PenLine, desc: "" },
  { id: "ai", label: "edu.qs.ai", icon: Sparkles, desc: "" },
  { id: "bank", label: "edu.qs.bank", icon: Library, desc: "" },
];

const ACCEPT = ".pdf,.docx,.txt,.md,.jpg,.jpeg,.png,.webp,.gif,.bmp,.heic,.heif";
const ACCEPT_TYPES = [
  "application/pdf", "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "text/plain", "text/markdown", "image/jpeg", "image/png", "image/webp", "image/gif", "image/bmp",
];

function isAcceptedFile(file: File): boolean {
  const name = file.name.toLowerCase();
  const exts = ACCEPT.split(",");
  return exts.some((ext) => name.endsWith(ext)) || ACCEPT_TYPES.includes(file.type);
}

function FileIcon({ name }: { name: string }) {
  const ext = name.split(".").pop()?.toLowerCase() ?? "";
  if (["jpg", "jpeg", "png", "webp", "gif", "bmp", "heic", "heif"].includes(ext))
    return <Image className="h-8 w-8 text-emerald-500" />;
  if (ext === "pdf") return <FileUp className="h-8 w-8 text-rose-500" />;
  if (ext === "docx") return <FileUp className="h-8 w-8 text-blue-500" />;
  return <FileUp className="h-8 w-8 text-muted" />;
}

/** Where the questions come from. Everything that is not typed by hand lands in
    the builder below as editable drafts: nothing is published automatically. */
export function QuestionSources({
  centerId,
  onAdd,
}: {
  centerId: string;
  onAdd: (questions: QuestionDraft[], flags: { index: number; reasons: string[] }[], note: string) => void;
}) {
  const { t } = useLanguage();
  const [tab, setTab] = useState<Tab>("file");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [topic, setTopic] = useState("");
  const [count, setCount] = useState(10);
  const [difficulty, setDifficulty] = useState("medium");
  const [q, setQ] = useState("");
  const [picked, setPicked] = useState<Record<string, BankQuestion>>({});
  const bank = useAsync(() => (tab === "bank" ? eduApi.bank(centerId, { q: q || undefined, limit: 20 }) : Promise.resolve(null)), [tab, q, centerId]);

  // Drag-and-drop state
  const [dragging, setDragging] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const dragCounter = useRef(0);

  const run = async (fn: () => Promise<{ questions: QuestionDraft[]; flagged: { index: number; reasons: string[] }[] }>, note: string) => {
    setBusy(true);
    setError(null);
    try {
      const r = await fn();
      onAdd(r.questions, r.flagged, note.replace("{n}", String(r.questions.length)));
      setSelectedFile(null);
      setPreview(null);
    } catch (e) {
      setError(errorText(e));
    }
    setBusy(false);
  };

  const handleFile = useCallback((file: File) => {
    if (!isAcceptedFile(file)) {
      setError("Qabul qilinadigan formatlar: PDF, Word (.docx), TXT, rasm (JPG, PNG, WebP, GIF)");
      return;
    }
    setError(null);
    setSelectedFile(file);
    // Create image preview
    if (file.type.startsWith("image/")) {
      const url = URL.createObjectURL(file);
      setPreview(url);
    } else {
      setPreview(null);
    }
  }, []);

  const uploadFile = () => {
    if (!selectedFile) return;
    run(() => eduApi.importTest(centerId, selectedFile), t("edu.qs.fileNote"));
  };

  const handleDragEnter = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    dragCounter.current++;
    setDragging(true);
  };
  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    dragCounter.current--;
    if (dragCounter.current === 0) setDragging(false);
  };
  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
  };
  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragging(false);
    dragCounter.current = 0;
    const files = e.dataTransfer.files;
    if (files.length > 0) handleFile(files[0]);
  };

  const formatSize = (bytes: number) => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  return (
    <section className="card mb-6 p-5">
      <div className="mb-4 flex flex-wrap gap-2" role="tablist" aria-label={t("edu.qs.source")}>
        {TABS.map(({ id, label, icon: Icon }) => (
          <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => { setTab(id); setError(null); }} className={`focusable flex items-center gap-2 rounded-xl px-3.5 py-2 text-sm font-semibold transition-colors ${tab === id ? "bg-primary text-on-primary" : "bg-card-hover text-muted hover:text-ink"}`}>
            <Icon className="h-4 w-4" /> {label ? t(label) : "Fayl / Rasm"}
          </button>
        ))}
      </div>
      <ErrorBox message={error} />

      {tab === "file" && (
        <div className="space-y-4">
          {/* Drag and drop zone */}
          <div
            onDragEnter={handleDragEnter}
            onDragLeave={handleDragLeave}
            onDragOver={handleDragOver}
            onDrop={handleDrop}
            onClick={() => !busy && fileRef.current?.click()}
            className={`group relative cursor-pointer rounded-2xl border-2 border-dashed p-6 text-center transition-all duration-300 ${
              dragging
                ? "border-primary bg-primary/10 shadow-[0_0_20px_rgb(var(--primary)/0.2)]"
                : selectedFile
                  ? "border-line bg-card-hover"
                  : "border-line hover:border-primary/50 hover:bg-card-hover"
            } ${busy ? "pointer-events-none opacity-60" : ""}`}
          >
            <input
              ref={fileRef}
              type="file"
              accept={ACCEPT}
              className="sr-only"
              disabled={busy}
              onChange={(e) => {
                const f = e.target.files?.[0];
                e.target.value = "";
                if (f) handleFile(f);
              }}
            />
            {!selectedFile ? (
              <div className="space-y-3">
                <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-primary/10 transition-transform group-hover:scale-110">
                  <Upload className="h-8 w-8 text-primary" />
                </div>
                <div>
                  <p className="text-base font-semibold text-ink">
                    {dragging ? "Faylni shu yerga tashlang" : "Faylni tashlang yoki bosing"}
                  </p>
                  <p className="mt-1 text-sm text-muted">
                    PDF, Word, matn fayllari va <span className="font-medium text-emerald-600 dark:text-emerald-400">rasmlar</span> qabul qilinadi
                  </p>
                </div>
                <div className="flex flex-wrap justify-center gap-2">
                  {[
                    { label: "PDF", color: "bg-rose-500/10 text-rose-600 dark:text-rose-400" },
                    { label: "Word", color: "bg-blue-500/10 text-blue-600 dark:text-blue-400" },
                    { label: "TXT", color: "bg-slate-500/10 text-slate-600 dark:text-slate-400" },
                    { label: "JPG", color: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400" },
                    { label: "PNG", color: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400" },
                    { label: "WebP", color: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400" },
                  ].map(({ label, color }) => (
                    <span key={label} className={`rounded-lg px-2 py-0.5 text-xs font-medium ${color}`}>
                      {label}
                    </span>
                  ))}
                </div>
                <p className="text-xs text-muted">
                  <Camera className="mr-1 inline h-3.5 w-3.5" />
                  Test rasmini suratga olib yuklang — AI o&apos;qib beradi
                </p>
              </div>
            ) : (
              <div className="flex items-center gap-4" onClick={(e) => e.stopPropagation()}>
                {preview ? (
                  <div className="h-20 w-20 flex-shrink-0 overflow-hidden rounded-xl border border-line">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={preview} alt="Preview" className="h-full w-full object-cover" />
                  </div>
                ) : (
                  <FileIcon name={selectedFile.name} />
                )}
                <div className="min-w-0 flex-1 text-left">
                  <p className="truncate font-semibold text-ink">{selectedFile.name}</p>
                  <p className="text-sm text-muted">{formatSize(selectedFile.size)}</p>
                </div>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setSelectedFile(null);
                    setPreview(null);
                  }}
                  className="focusable rounded-lg p-2 text-muted hover:bg-card-hover hover:text-ink"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            )}
          </div>

          {/* Upload button */}
          {selectedFile && (
            <button
              type="button"
              className="btn-primary focusable w-full gap-2"
              disabled={busy}
              onClick={uploadFile}
            >
              {busy ? (
                <>
                  <span className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-on-primary/30 border-t-on-primary" />
                  AI o&apos;qimoqda… Biroz kuting
                </>
              ) : (
                <>
                  <Sparkles className="h-4 w-4" />
                  Savollarni o&apos;qish
                </>
              )}
            </button>
          )}

          {/* Info box */}
          <div className="rounded-xl bg-card-hover p-3 text-xs text-muted space-y-1">
            <p>📄 <b>PDF / Word</b> — savollar «1.» yoki «1)» bilan raqamlangan bo&apos;lsa, avtomatik ajratiladi</p>
            <p>📸 <b>Rasm</b> — test rasmini suratga oling, AI matnni o&apos;qib savollarni ajratadi</p>
            <p>📝 <b>TXT</b> — oddiy matn fayllar ham qabul qilinadi</p>
          </div>
        </div>
      )}

      {tab === "manual" && <p className="text-sm text-muted">{t("edu.qs.manualInfo")}</p>}

      {tab === "ai" && (
        <div className="space-y-4">
          <Field label={t("edu.qs.topic")} hint={t("edu.qs.topicHint")}><input className={inputCls} maxLength={300} value={topic} onChange={(e) => setTopic(e.target.value)} /></Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t("edu.qs.count")}><input type="number" min={1} max={30} className={inputCls} value={count} onChange={(e) => setCount(Math.min(30, Math.max(1, Number(e.target.value) || 1)))} /></Field>
            <Field label={t("edu.tf.difficulty")}><select className={inputCls} value={difficulty} onChange={(e) => setDifficulty(e.target.value)}><option value="easy">{t("edu.tf.easy")}</option><option value="medium">{t("edu.tf.medium")}</option><option value="hard">{t("edu.tf.hard")}</option></select></Field>
          </div>
          <button type="button" className="btn-primary focusable" disabled={busy || topic.trim().length < 3} onClick={() => run(() => eduApi.generate(centerId, { topic: topic.trim(), count, difficulty }), t("edu.qs.aiNote"))}>
            <Sparkles className="h-4 w-4" /> {busy ? t("edu.qs.writing") : t("edu.qs.generate")}
          </button>
        </div>
      )}
      {tab === "bank" && (
        <div>
          <input className={`${inputCls} mb-3 max-w-sm`} placeholder={t("edu.qs.searchPh")} aria-label={t("edu.qs.search")} value={q} onChange={(e) => setQ(e.target.value)} />
          {bank.loading && !bank.data ? <div className="skeleton h-24" /> : bank.data && bank.data.items.length === 0 ? <p className="text-sm text-muted">{t("edu.qs.nothing")}</p> : (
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
          <button type="button" className="btn-primary focusable mt-3" disabled={Object.keys(picked).length === 0} onClick={() => { const qs = Object.values(picked).map((b): QuestionDraft => ({ type: b.type, prompt: b.passage ? `${b.passage}\n\n${b.prompt}` : b.prompt, options: b.options, answer: b.answer, explanation_uz: b.explanation_uz })); onAdd(qs, [], t("edu.qs.bankNote", { n: qs.length })); setPicked({}); }}>
            {t("edu.qs.addPicked", { n: Object.keys(picked).length })}
          </button>
        </div>
      )}
    </section>
  );
}
