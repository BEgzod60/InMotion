"use client";

import { FormEvent, useState } from "react";
import { Trash2 } from "lucide-react";
import { useConfirm, useToast } from "@/components/admin/AdminProviders";
import { AdminPage, Field, inputClass } from "@/components/admin/AdminPage";
import { Skeleton } from "@/components/ui/Skeleton";
import { AdminApiError } from "@/lib/adminApi";
import { adminCategories, adminLanguages } from "@/lib/adminCatalogApi";
import { useAsync } from "@/lib/hooks/useAsync";
import type { Language } from "@/types/catalog";

const EMPTY = { code: "", name: "", native_name: "", flag: "", category_id: "" };

export default function AdminLanguagesPage() {
  const confirm = useConfirm();
  const toast = useToast();
  const list = useAsync(() => adminLanguages.list(), []);
  const categories = useAsync(() => adminCategories.list(), []);
  const [form, setForm] = useState(EMPTY);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const languages = list.data ?? [];

  function fail(e: unknown, fallback: string) {
    toast.error(e instanceof AdminApiError ? e.message : fallback);
    setError(e instanceof AdminApiError ? e.message : fallback);
  }

  async function create(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await adminLanguages.create({
        ...form,
        native_name: form.native_name || null,
        flag: form.flag || null,
        category_id: form.category_id || null,
        order: languages.length * 10,
      });
      setForm(EMPTY);
      toast.success("Til qo'shildi.");
      list.reload();
    } catch (e) {
      fail(e, "Til qo'shilmadi");
    } finally {
      setBusy(false);
    }
  }

  async function patch(language: Language, body: Record<string, unknown>) {
    setError(null);
    try {
      await adminLanguages.update(language.id, body);
      toast.success("Saqlandi.");
      list.reload();
    } catch (e) {
      fail(e, "Saqlab bo'lmadi");
    }
  }

  async function remove(language: Language) {
    const ok = await confirm({
      title: `"${language.name}" tilini o'chiramizmi?`,
      confirmLabel: "O'chirish",
      danger: true,
    });
    if (!ok) return;
    setError(null);
    try {
      await adminLanguages.remove(language.id);
      toast.success("Til o'chirildi.");
      list.reload();
    } catch (e) {
      fail(e, "O'chirib bo'lmadi");
    }
  }

  return (
    <AdminPage
      icon="Languages"
      title="Tillar"
      description="Yangi til qo'shsangiz, u tanlangan kategoriya ostida yon menyuda darhol paydo bo'ladi."
      error={error}
    >
      <form onSubmit={create} className="card mb-6 grid gap-4 p-5 md:grid-cols-3 xl:grid-cols-5">
        <Field label="Kod" hint="ISO: de, fr, es">
          <input
            required
            value={form.code}
            onChange={(e) => setForm({ ...form, code: e.target.value })}
            className={inputClass}
            placeholder="de"
          />
        </Field>
        <Field label="Nomi">
          <input
            required
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            className={inputClass}
            placeholder="Nemis tili"
          />
        </Field>
        <Field label="Asl nomi">
          <input
            value={form.native_name}
            onChange={(e) => setForm({ ...form, native_name: e.target.value })}
            className={inputClass}
            placeholder="Deutsch"
          />
        </Field>
        <Field label="Bayroq">
          <input
            value={form.flag}
            onChange={(e) => setForm({ ...form, flag: e.target.value })}
            className={inputClass}
            placeholder="🇩🇪"
          />
        </Field>
        <Field label="Kategoriya">
          <select
            value={form.category_id}
            onChange={(e) => setForm({ ...form, category_id: e.target.value })}
            className={inputClass}
          >
            <option value="">— yo&apos;q —</option>
            {(categories.data ?? []).map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </Field>
        <div className="flex items-end md:col-span-3 xl:col-span-5">
          <button type="submit" disabled={busy} className="btn-primary focusable">
            {busy ? "Qo'shilmoqda..." : "Til qo'shish"}
          </button>
        </div>
      </form>

      {list.loading ? (
        <Skeleton className="h-64 w-full rounded-2xl" />
      ) : (
        <div className="card overflow-hidden">
          <ul className="divide-y divide-line">
            {languages.map((language) => (
              <li key={language.id} className="flex flex-wrap items-center gap-3 p-4">
                <span className="text-2xl" aria-hidden>
                  {language.flag ?? "🌐"}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold text-ink">{language.name}</p>
                  <p className="truncate text-xs text-muted">
                    {language.code}
                    {language.native_name ? ` · ${language.native_name}` : ""}
                  </p>
                </div>
                <label className="flex items-center gap-2 text-xs text-muted">
                  <input
                    type="checkbox"
                    checked={language.is_active}
                    onChange={(e) => patch(language, { is_active: e.target.checked })}
                    className="h-4 w-4 accent-[#0165FE]"
                  />
                  Faol
                </label>
                <button
                  type="button"
                  onClick={() => remove(language)}
                  className="focusable rounded-lg p-2 text-rose-300 hover:bg-rose-500/10"
                  aria-label={`${language.name} ni o'chirish`}
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </li>
            ))}
            {languages.length === 0 && (
              <li className="p-6 text-center text-sm text-muted">Til qo&apos;shilmagan.</li>
            )}
          </ul>
        </div>
      )}
    </AdminPage>
  );
}
