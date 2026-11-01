"use client";

import { FormEvent, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { FilePlus2, FolderPlus, Plus, Search } from "lucide-react";
import { AdminPage, Field, inputClass, StatusBadge, tdClass, thClass } from "@/components/admin/AdminPage";
import { useToast } from "@/components/admin/AdminProviders";
import { EmptyState } from "@/components/ui/EmptyState";
import { Skeleton } from "@/components/ui/Skeleton";
import { adminFetch, errorMessage } from "@/lib/adminApi";
import { adminCategories, adminTests } from "@/lib/adminCatalogApi";
import { useAsync } from "@/lib/hooks/useAsync";
import type { AdminTest } from "@/types/catalog";

const FILTERS = [
  { key: "", label: "Hammasi" },
  { key: "draft", label: "Qoralama" },
  { key: "review", label: "Ko'rib chiqilmoqda" },
  { key: "published", label: "Nashr qilingan" },
  { key: "archived", label: "Arxivda" },
];

export default function AdminTestsPage() {
  const router = useRouter();
  const toast = useToast();
  const tests = useAsync(() => adminTests.list(), []);
  const categories = useAsync(() => adminCategories.list(), []);

  const [name, setName] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [creating, setCreating] = useState(false);
  const [status, setStatus] = useState("");
  const [search, setSearch] = useState("");
  const [sectionFilter, setSectionFilter] = useState("");
  const nameInput = useRef<HTMLInputElement>(null);

  const rows = useMemo(() => tests.data ?? [], [tests.data]);
  const categoryName = (id: string | null) => (categories.data ?? []).find((c) => c.id === id)?.name ?? "—";

  const counts = useMemo(() => {
    const result: Record<string, number> = { "": rows.length };
    rows.forEach((t) => (result[t.status] = (result[t.status] ?? 0) + 1));
    return result;
  }, [rows]);

  const sections = (categories.data ?? []).filter((c) => !c.parent_id);
  const testsIn = (id: string) => rows.filter((t) => t.category_id === id).length;

  // "+ Test" on a section card: preselect that section and jump to the form.
  function startIn(id: string) {
    setCategoryId(id);
    nameInput.current?.scrollIntoView({ behavior: "smooth", block: "center" });
    nameInput.current?.focus({ preventScroll: true });
  }

  const visible = rows.filter(
    (t) =>
      (!status || t.status === status) &&
      (!sectionFilter || t.category_id === sectionFilter) &&
      t.name.toLowerCase().includes(search.trim().toLowerCase()),
  );

  async function createTest(e: FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    setCreating(true);
    try {
      const created = await adminFetch<AdminTest>("/admin/tests", {
        method: "POST",
        body: JSON.stringify({ name: name.trim(), category_id: categoryId || null }),
      });
      toast.success("Imtihon yaratildi. Endi modul va savollarni qo'shing.");
      router.push(`/admin/tests/${created.id}`);
    } catch (err) {
      toast.error(errorMessage(err, "Imtihonni yaratib bo'lmadi"));
      setCreating(false);
    }
  }

  return (
    <AdminPage
      icon="ClipboardList"
      title="Imtihonlar"
      description="Testlarni yarating, savollar qo'shing va talabalarga nashr qiling."
      error={tests.error}
    >
      <ol className="mb-6 grid gap-3 text-sm text-muted sm:grid-cols-3" aria-label="Qadamlar">
        {[
          "Bo'limni tanlang va test nomini yozing",
          "Modul va savollarni qo'shing (qo'lda yoki AI import)",
          "Holatni «Nashr qilingan» ga o'tkazing",
        ].map((text, i) => (
          <li key={text} className="card flex items-center gap-3 p-4">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary text-sm font-bold text-on-primary">
              {i + 1}
            </span>
            {text}
          </li>
        ))}
      </ol>

      <section className="mb-8" aria-label="Bo'limlar">
        <div className="mb-3 flex items-center justify-between gap-3">
          <h2 className="text-lg font-bold text-ink">Bo&apos;limlar</h2>
          <Link href="/admin/categories" className="focusable flex items-center gap-1.5 text-sm font-semibold text-primary hover:underline">
            <FolderPlus className="h-4 w-4" aria-hidden /> Yangi bo&apos;lim qo&apos;shish
          </Link>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {sections.map((c) => (
            <div key={c.id} className="card flex items-center justify-between gap-3 p-4">
              <button
                type="button"
                onClick={() => setSectionFilter(sectionFilter === c.id ? "" : c.id)}
                aria-pressed={sectionFilter === c.id}
                className="focusable min-w-0 rounded text-left"
              >
                <span className={`block truncate font-semibold ${sectionFilter === c.id ? "text-primary" : "text-ink"}`}>
                  {c.name}
                </span>
                <span className="text-sm text-muted">{testsIn(c.id)} ta test</span>
              </button>
              <button
                type="button"
                onClick={() => startIn(c.id)}
                className="btn-ghost focusable h-9 shrink-0 gap-1 px-3 text-sm"
                aria-label={`${c.name} bo'limiga test qo'shish`}
              >
                <Plus className="h-4 w-4" aria-hidden /> Test
              </button>
            </div>
          ))}
        </div>
      </section>

      <form onSubmit={createTest} className="card mb-8 grid gap-5 p-6 md:grid-cols-[1fr_260px_auto] md:items-end">
        <Field label="Yangi imtihon nomi">
          <input
            ref={nameInput}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Masalan: SAT Mock #2"
            className={inputClass}
            required
          />
        </Field>
        <Field label="Yo'nalish" hint="Talaba qayerda ko'radi">
          <select value={categoryId} onChange={(e) => setCategoryId(e.target.value)} className={inputClass}>
            <option value="">— keyin tanlayman —</option>
            {(categories.data ?? []).map((c) => (
              <option key={c.id} value={c.id}>
                {c.parent_id ? "   " : ""}
                {c.name}
              </option>
            ))}
          </select>
        </Field>
        <button type="submit" disabled={creating || !name.trim()} className="btn-primary focusable h-11 gap-2 px-6 text-base">
          <FilePlus2 className="h-5 w-5" aria-hidden />
          {creating ? "Yaratilmoqda…" : "Yaratish"}
        </button>
      </form>

      <div className="mb-5 flex flex-wrap items-center gap-3">
        <div className="flex flex-wrap gap-2" role="group" aria-label="Holat bo'yicha">
          {FILTERS.map((f) => (
            <button
              key={f.key}
              type="button"
              onClick={() => setStatus(f.key)}
              aria-pressed={status === f.key}
              className={`focusable rounded-full px-4 py-2 text-base font-semibold transition-colors ${
                status === f.key ? "bg-primary text-on-primary" : "border border-line bg-card text-ink hover:bg-card-hover"
              }`}
            >
              {f.label} ({counts[f.key] ?? 0})
            </button>
          ))}
        </div>
        <div className="relative ml-auto w-full sm:w-72">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Nomi bo'yicha qidirish"
            aria-label="Imtihon qidirish"
            className={`${inputClass} w-full pl-10`}
          />
        </div>
      </div>

      {tests.loading ? (
        <Skeleton className="h-64 w-full rounded-2xl" />
      ) : visible.length === 0 ? (
        <EmptyState
          icon="ClipboardList"
          title={rows.length === 0 ? "Hali imtihon yo'q" : "Hech narsa topilmadi"}
          description={
            rows.length === 0
              ? "Yuqoridagi shaklda birinchi imtihonni yarating."
              : "Boshqa holat yoki so'zni sinab ko'ring."
          }
        />
      ) : (
        <div className="card overflow-x-auto">
          <table className="w-full min-w-[820px]">
            <thead>
              <tr className="border-b border-line">
                <th scope="col" className={thClass}>Nomi</th>
                <th scope="col" className={thClass}>Yo&apos;nalish</th>
                <th scope="col" className={thClass}>Holat</th>
                <th scope="col" className={thClass}>Savollar</th>
                <th scope="col" className={thClass}>Urinishlar</th>
                <th scope="col" className={thClass}>Narx</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {visible.map((t) => (
                <tr key={t.id} className="hover:bg-card-hover">
                  <td className={tdClass}>
                    <Link href={`/admin/tests/${t.id}`} className="focusable rounded font-semibold text-primary hover:underline">
                      {t.name}
                    </Link>
                    <p className="text-sm text-muted">
                      {new Date(t.created_at).toLocaleDateString("uz-UZ", { day: "numeric", month: "short", year: "numeric" })}
                    </p>
                  </td>
                  <td className={`${tdClass} text-muted`}>{categoryName(t.category_id)}</td>
                  <td className={tdClass}>
                    <StatusBadge status={t.status} />
                  </td>
                  <td className={`${tdClass} ${t.question_count === 0 ? "text-rose-500" : "text-ink"}`}>
                    {t.question_count}
                  </td>
                  <td className={`${tdClass} text-muted`}>{t.attempts_count}</td>
                  <td className={`${tdClass} text-muted`}>{t.price_type === "free" ? "Bepul" : "Pullik"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </AdminPage>
  );
}
