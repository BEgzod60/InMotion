"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ImagePlus } from "lucide-react";
import { useToast } from "@/components/admin/AdminProviders";
import { CenterLogo, ErrorBox, Field, inputCls } from "@/components/education/ui";
import { useLanguage } from "@/components/providers/LanguageProvider";
import { PageHeader } from "@/components/ui/PageHeader";
import { eduApi, errorText } from "@/lib/educationApi";

export default function ApplyPage() {
  const router = useRouter();
  const toast = useToast();
  const { t } = useLanguage();
  const [form, setForm] = useState({ name: "", description: "", contact_phone: "", contact_email: "", address: "" });
  const [logo, setLogo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));

  const pickLogo = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    try {
      setLogo((await eduApi.uploadLogo(file)).url);
    } catch (e) {
      setError(errorText(e));
    }
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await eduApi.apply({
        name: form.name.trim(),
        description: form.description.trim(),
        logo_url: logo,
        contact_phone: form.contact_phone.trim() || null,
        contact_email: form.contact_email.trim() || null,
        address: form.address.trim() || null,
      });
      toast.success(t("edu.ap.sent"));
      router.push("/education");
    } catch (err) {
      setError(errorText(err));
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto w-full max-w-2xl">
      <PageHeader icon="GraduationCap" title={t("edu.ap.title")} description={t("edu.ap.sub")} />
      <ErrorBox message={error} />
      <form onSubmit={submit} className="card space-y-5 p-5 sm:p-6">
        <div className="flex items-center gap-4">
          <CenterLogo src={logo} name={form.name || "M"} size={72} />
          <label className="btn-ghost focusable cursor-pointer">
            <ImagePlus className="h-4 w-4" /> {t("edu.ap.logo")}
            <input type="file" accept="image/png,image/jpeg,image/webp,image/gif" className="sr-only" onChange={(e) => pickLogo(e.target.files?.[0])} />
          </label>
          <span className="text-xs text-muted">{t("edu.ap.logoHint")}</span>
        </div>
        <Field label={t("edu.ap.name")}>
          <input required minLength={3} maxLength={120} className={inputCls} value={form.name} onChange={set("name")} placeholder={t("edu.ap.namePh")} />
        </Field>
        <Field label={t("edu.tf.desc")} hint={t("edu.ap.descHint")}>
          <textarea rows={4} maxLength={2000} className={inputCls} value={form.description} onChange={set("description")} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t("edu.ap.phone")}>
            <input type="tel" maxLength={32} className={inputCls} value={form.contact_phone} onChange={set("contact_phone")} placeholder="+998 90 123 45 67" />
          </Field>
          <Field label="Email">
            <input type="email" className={inputCls} value={form.contact_email} onChange={set("contact_email")} />
          </Field>
        </div>
        <Field label={t("edu.ap.address")}>
          <input maxLength={255} className={inputCls} value={form.address} onChange={set("address")} />
        </Field>
        <div className="flex justify-end gap-2">
          <button type="button" className="btn-ghost focusable" onClick={() => router.push("/education")}>{t("edu.cancel")}</button>
          <button type="submit" className="btn-primary focusable" disabled={busy || form.name.trim().length < 3}>
            {busy ? t("edu.ap.sending") : t("edu.ap.send")}
          </button>
        </div>
      </form>
    </div>
  );
}
