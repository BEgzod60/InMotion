"use client";

import { FormEvent, useState } from "react";
import { Pencil, Trash2 } from "lucide-react";
import { useConfirm, useToast } from "@/components/admin/AdminProviders";
import { AdminPage, Field, inputClass, textareaClass } from "@/components/admin/AdminPage";
import { Skeleton } from "@/components/ui/Skeleton";
import { formatPrice, type Plan } from "@/features/premium/plans";
import { AdminApiError } from "@/lib/adminApi";
import { adminPlans } from "@/lib/adminCatalogApi";
import { useAsync } from "@/lib/hooks/useAsync";

interface FormState {
  slug: string;
  name: string;
  price_per_day: string;
  price_per_month: string;
  tagline: string;
  cta_label: string;
  order: string;
  /** One feature per line. */
  features: string;
  is_recommended: boolean;
  is_active: boolean;
}

const EMPTY: FormState = {
  slug: "",
  name: "",
  price_per_day: "",
  price_per_month: "",
  tagline: "",
  cta_label: "Tanlash",
  order: "0",
  features: "",
  is_recommended: false,
  is_active: true,
};

function toForm(plan: Plan): FormState {
  return {
    slug: plan.slug,
    name: plan.name,
    price_per_day: String(plan.price_per_day),
    price_per_month: String(plan.price_per_month),
    tagline: plan.tagline ?? "",
    cta_label: plan.cta_label,
    order: String(plan.order),
    features: plan.features.join("\n"),
    is_recommended: plan.is_recommended,
    is_active: plan.is_active,
  };
}

export default function AdminPlansPage() {
  const confirm = useConfirm();
  const toast = useToast();
  const list = useAsync(() => adminPlans.list(), []);
  const [form, setForm] = useState<FormState>(EMPTY);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const plans = list.data ?? [];

  function fail(e: unknown, fallback: string) {
    toast.error(e instanceof AdminApiError ? e.message : fallback);
    setError(e instanceof AdminApiError ? e.message : fallback);
  }

  function reset() {
    setForm(EMPTY);
    setEditingId(null);
  }

  async function save(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const body = {
      slug: form.slug.trim(),
      name: form.name.trim(),
      price_per_day: Number(form.price_per_day),
      price_per_month: Number(form.price_per_month),
      tagline: form.tagline.trim() || null,
      cta_label: form.cta_label.trim() || "Tanlash",
      order: Number(form.order) || 0,
      features: form.features.split("\n"),
      is_recommended: form.is_recommended,
      is_active: form.is_active,
    };
    try {
      if (editingId) await adminPlans.update(editingId, body);
      else await adminPlans.create(body);
      reset();
      toast.success("Tarif saqlandi.");
      list.reload();
    } catch (err) {
      fail(err, "Tarifni saqlab bo'lmadi");
    } finally {
      setBusy(false);
    }
  }

  async function toggleActive(plan: Plan) {
    setError(null);
    try {
      await adminPlans.update(plan.id, { is_active: !plan.is_active });
      toast.success("Holat o'zgardi.");
      list.reload();
    } catch (err) {
      fail(err, "Holatni o'zgartirib bo'lmadi");
    }
  }

  async function remove(plan: Plan) {
    const ok = await confirm({
      title: `"${plan.name}" tarifini o'chiramizmi?`,
      message: "Tarif butunlay o'chadi. Faqat yashirish uchun \"Faol\" belgisini oling.",
      confirmLabel: "O'chirish",
      danger: true,
    });
    if (!ok) return;
    setError(null);
    try {
      await adminPlans.remove(plan.id);
      if (editingId === plan.id) reset();
      toast.success("Tarif o'chirildi.");
      list.reload();
    } catch (err) {
      fail(err, "O'chirib bo'lmadi");
    }
  }

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) =>
    setForm((f) => ({ ...f, [key]: value }));

  return (
    <AdminPage
      icon="Crown"
      title="Obuna tariflari"
      description="Talabalar /app/premium sahifasida ko'radigan tariflar. Bu yerda qo'shilgan, o'zgartirilgan yoki yashirilgan tarif saytda darhol aks etadi."
      error={error}
    >
      <form onSubmit={save} className="card mb-6 grid gap-4 p-5 md:grid-cols-2 xl:grid-cols-4">
        <div className="md:col-span-2 xl:col-span-4">
          <p className="text-sm font-semibold text-ink">
            {editingId ? "Tarifni tahrirlash" : "Yangi tarif qo'shish"}
          </p>
        </div>
        <Field label="Slug" hint="Lotin harf, raqam va '-': masalan 'pro'">
          <input required value={form.slug} onChange={(e) => set("slug", e.target.value)} className={inputClass} placeholder="pro" />
        </Field>
        <Field label="Nomi">
          <input required value={form.name} onChange={(e) => set("name", e.target.value)} className={inputClass} placeholder="PRO" />
        </Field>
        <Field label="Narx (so'm / kun)">
          <input required type="number" min={0} value={form.price_per_day} onChange={(e) => set("price_per_day", e.target.value)} className={inputClass} placeholder="2500" />
        </Field>
        <Field label="Narx (so'm / oy)">
          <input required type="number" min={0} value={form.price_per_month} onChange={(e) => set("price_per_month", e.target.value)} className={inputClass} placeholder="75000" />
        </Field>
        <div className="md:col-span-2">
          <Field label="Qisqa izoh">
            <input value={form.tagline} onChange={(e) => set("tagline", e.target.value)} className={inputClass} placeholder="Eng maqbul tanlov" maxLength={255} />
          </Field>
        </div>
        <Field label="Tugma matni">
          <input required value={form.cta_label} onChange={(e) => set("cta_label", e.target.value)} className={inputClass} maxLength={64} />
        </Field>
        <Field label="Tartib raqami" hint="Kichigi birinchi chiqadi">
          <input type="number" value={form.order} onChange={(e) => set("order", e.target.value)} className={inputClass} />
        </Field>
        <div className="md:col-span-2 xl:col-span-4">
          <Field label="Imkoniyatlar" hint="Har bir qatorga bittadan (ko'pi bilan 12 ta)">
            <textarea value={form.features} onChange={(e) => set("features", e.target.value)} className={textareaClass} rows={5} placeholder={"300 ta Full Mock\nJavoblar tahlili"} />
          </Field>
        </div>
        <div className="flex flex-wrap items-center gap-5 md:col-span-2 xl:col-span-4">
          <label className="flex items-center gap-2 text-sm text-ink">
            <input type="checkbox" checked={form.is_recommended} onChange={(e) => set("is_recommended", e.target.checked)} className="h-4 w-4 accent-[#EC4899]" />
            “Sizga tavsiya etamiz” deb belgilash
          </label>
          <label className="flex items-center gap-2 text-sm text-ink">
            <input type="checkbox" checked={form.is_active} onChange={(e) => set("is_active", e.target.checked)} className="h-4 w-4 accent-[#EC4899]" />
            Saytda ko&apos;rsatish
          </label>
          <div className="ml-auto flex gap-2">
            {editingId && (
              <button type="button" onClick={reset} className="btn-ghost focusable">
                Bekor qilish
              </button>
            )}
            <button type="submit" disabled={busy} className="btn-primary focusable">
              {busy ? "Saqlanmoqda..." : editingId ? "Saqlash" : "Tarif qo'shish"}
            </button>
          </div>
        </div>
      </form>

      {list.loading ? (
        <Skeleton className="h-40 w-full rounded-2xl" />
      ) : (
        <div className="card overflow-hidden">
          <ul className="divide-y divide-line">
            {plans.map((plan) => (
              <li key={plan.id} className="flex flex-wrap items-center gap-3 p-4">
                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-center gap-2 font-semibold text-ink">
                    {plan.name}
                    {plan.is_recommended && (
                      <span className="rounded-full bg-primary-tint px-2 py-0.5 text-xs font-semibold text-primary">Tavsiya</span>
                    )}
                    {!plan.is_active && (
                      <span className="rounded-full bg-card-hover px-2 py-0.5 text-xs font-semibold text-muted">Yashirin</span>
                    )}
                  </p>
                  <p className="truncate text-xs text-muted">
                    {formatPrice(plan.price_per_day)} so&apos;m / kun · {formatPrice(plan.price_per_month)} so&apos;m / oy ·{" "}
                    {plan.features.length} ta imkoniyat
                  </p>
                </div>

                <label className="flex items-center gap-2 text-xs text-muted">
                  <input type="checkbox" checked={plan.is_active} onChange={() => toggleActive(plan)} className="h-4 w-4 accent-[#EC4899]" />
                  Faol
                </label>
                <button
                  type="button"
                  onClick={() => {
                    setForm(toForm(plan));
                    setEditingId(plan.id);
                    window.scrollTo({ top: 0, behavior: "smooth" });
                  }}
                  className="focusable rounded-lg p-2 text-muted hover:bg-card-hover hover:text-ink"
                  aria-label={`${plan.name} ni tahrirlash`}
                >
                  <Pencil className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => remove(plan)}
                  className="focusable rounded-lg p-2 text-rose-300 hover:bg-rose-500/10"
                  aria-label={`${plan.name} ni o'chirish`}
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </li>
            ))}
            {plans.length === 0 && (
              <li className="p-6 text-center text-sm text-muted">Tarif yo&apos;q.</li>
            )}
          </ul>
        </div>
      )}
    </AdminPage>
  );
}
