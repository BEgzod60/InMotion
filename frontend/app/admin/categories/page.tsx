"use client";

import { FormEvent, useState } from "react";
import { ChevronDown, ChevronUp, Trash2 } from "lucide-react";
import { useConfirm, useToast } from "@/components/admin/AdminProviders";
import { AdminPage, Field, inputClass, textareaClass } from "@/components/admin/AdminPage";
import { Icon, ICON_NAMES } from "@/components/ui/Icon";
import { Skeleton } from "@/components/ui/Skeleton";
import { adminCategories } from "@/lib/adminCatalogApi";
import { AdminApiError } from "@/lib/adminApi";
import { useAsync } from "@/lib/hooks/useAsync";
import type { Category } from "@/types/catalog";

const EMPTY = {
  slug: "",
  name: "",
  description: "",
  icon: "BookOpen",
  parent_id: "",
};

export default function AdminCategoriesPage() {
  const confirm = useConfirm();
  const toast = useToast();
  const list = useAsync(() => adminCategories.list(), []);
  const [form, setForm] = useState(EMPTY);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const categories = list.data ?? [];

  function fail(e: unknown, fallback: string) {
    toast.error(e instanceof AdminApiError ? e.message : fallback);
    setError(e instanceof AdminApiError ? e.message : fallback);
  }

  async function create(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await adminCategories.create({
        ...form,
        description: form.description || null,
        parent_id: form.parent_id || null,
        order: categories.length * 10,
      });
      setForm(EMPTY);
      toast.success("Kategoriya qo'shildi.");
      list.reload();
    } catch (e) {
      fail(e, "Kategoriya yaratilmadi");
    } finally {
      setBusy(false);
    }
  }

  async function patch(category: Category, body: Record<string, unknown>) {
    setError(null);
    try {
      await adminCategories.update(category.id, body);
      toast.success("Saqlandi.");
      list.reload();
    } catch (e) {
      fail(e, "Saqlab bo'lmadi");
    }
  }

  async function move(index: number, direction: -1 | 1) {
    const next = [...categories];
    const target = index + direction;
    if (target < 0 || target >= next.length) return;
    [next[index], next[target]] = [next[target], next[index]];
    setError(null);
    try {
      await adminCategories.reorder(next.map((c) => c.id));
      toast.success("Tartib saqlandi.");
      list.reload();
    } catch (e) {
      fail(e, "Tartibni saqlab bo'lmadi");
    }
  }

  async function remove(category: Category) {
    const ok = await confirm({
      title: `"${category.name}" kategoriyasini o'chiramizmi?`,
      message: "Ichida test, kurs yoki til bo'lsa, o'chirib bo'lmaydi. Vaqtincha yashirish uchun \"Faol\" belgisini oling.",
      confirmLabel: "O'chirish",
      danger: true,
    });
    if (!ok) return;
    setError(null);
    try {
      await adminCategories.remove(category.id);
      toast.success("Kategoriya o'chirildi.");
      list.reload();
    } catch (e) {
      fail(e, "O'chirib bo'lmadi");
    }
  }

  return (
    <AdminPage
      icon="Library"
      title="Kategoriyalar"
      description="Yon menyudagi imtihon yo'nalishlari. Bu yerda qo'shilgan kategoriya frontendda avtomatik ko'rinadi."
      error={error}
    >
      <form onSubmit={create} className="card mb-6 grid gap-4 p-5 md:grid-cols-2 xl:grid-cols-3">
        <Field label="Slug" hint="URL uchun: masalan 'nemis-tili'">
          <input
            required
            value={form.slug}
            onChange={(e) => setForm({ ...form, slug: e.target.value })}
            className={inputClass}
            placeholder="ielts"
          />
        </Field>
        <Field label="Nomi">
          <input
            required
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            className={inputClass}
            placeholder="IELTS"
          />
        </Field>
        <Field label="Ikonka">
          <select
            value={form.icon}
            onChange={(e) => setForm({ ...form, icon: e.target.value })}
            className={inputClass}
          >
            {ICON_NAMES.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Ota kategoriya" hint="Ichki bo'lim qilish uchun">
          <select
            value={form.parent_id}
            onChange={(e) => setForm({ ...form, parent_id: e.target.value })}
            className={inputClass}
          >
            <option value="">— yo&apos;q —</option>
            {categories
              .filter((c) => !c.parent_id)
              .map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
          </select>
        </Field>
        <div className="md:col-span-2">
          <Field label="Tavsif">
            <textarea
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              className={textareaClass}
              placeholder="Kategoriya haqida qisqacha"
            />
          </Field>
        </div>
        <div className="flex items-end">
          <button type="submit" disabled={busy} className="btn-primary focusable w-full">
            {busy ? "Qo'shilmoqda..." : "Kategoriya qo'shish"}
          </button>
        </div>
      </form>

      {list.loading ? (
        <Skeleton className="h-64 w-full rounded-2xl" />
      ) : (
        <div className="card overflow-hidden">
          <ul className="divide-y divide-line">
            {categories.map((category, index) => (
              <li key={category.id} className="flex flex-wrap items-center gap-3 p-4">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-card-hover text-primary">
                  <Icon name={category.icon} className="h-4 w-4" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold text-ink">
                    {category.name}
                    {category.parent_id && <span className="ml-2 text-xs text-muted">(ichki)</span>}
                  </p>
                  <p className="truncate text-xs text-muted">/{category.slug}</p>
                </div>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => move(index, -1)}
                    disabled={index === 0}
                    className="focusable rounded-lg p-2 text-muted hover:bg-card-hover hover:text-ink disabled:opacity-30"
                    aria-label="Yuqoriga"
                  >
                    <ChevronUp className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => move(index, 1)}
                    disabled={index === categories.length - 1}
                    className="focusable rounded-lg p-2 text-muted hover:bg-card-hover hover:text-ink disabled:opacity-30"
                    aria-label="Pastga"
                  >
                    <ChevronDown className="h-4 w-4" />
                  </button>
                </div>

                <label className="flex items-center gap-2 text-xs text-muted">
                  <input
                    type="checkbox"
                    checked={category.is_active}
                    onChange={(e) => patch(category, { is_active: e.target.checked })}
                    className="h-4 w-4 accent-[#0165FE]"
                  />
                  Faol
                </label>
                <label className="flex items-center gap-2 text-xs text-muted">
                  <input
                    type="checkbox"
                    checked={category.show_in_nav}
                    onChange={(e) => patch(category, { show_in_nav: e.target.checked })}
                    className="h-4 w-4 accent-[#0165FE]"
                  />
                  Menyuda
                </label>

                <button
                  type="button"
                  onClick={() => remove(category)}
                  className="focusable rounded-lg p-2 text-rose-300 hover:bg-rose-500/10"
                  aria-label={`${category.name} ni o'chirish`}
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </li>
            ))}
            {categories.length === 0 && (
              <li className="p-6 text-center text-sm text-muted">Kategoriya yo&apos;q.</li>
            )}
          </ul>
        </div>
      )}
    </AdminPage>
  );
}
