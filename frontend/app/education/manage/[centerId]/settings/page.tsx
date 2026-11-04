"use client";

import { useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { ImagePlus } from "lucide-react";
import { useToast } from "@/components/admin/AdminProviders";
import { useCenter } from "@/components/education/CenterContext";
import { CenterLogo, ErrorBox, Field, inputCls } from "@/components/education/ui";
import { useLanguage } from "@/components/providers/LanguageProvider";
import { PageHeader } from "@/components/ui/PageHeader";
import { eduApi, errorText } from "@/lib/educationApi";

export default function SettingsPage() {
  const { centerId } = useParams<{ centerId: string }>();
  const { t } = useLanguage();
  const center = useCenter();
  const router = useRouter();
  const toast = useToast();
  const [f, setF] = useState({
    name: center.name, description: center.description, contact_phone: center.contact_phone ?? "",
    contact_email: center.contact_email ?? "", address: center.address ?? "",
  });
  const [logo, setLogo] = useState(center.logo_url);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value });

  if (center.my_role !== "owner") return <ErrorBox message={t("edu.set.ownerOnly")} />;

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await eduApi.updateCenter(centerId, {
        name: f.name.trim(), description: f.description.trim(), logo_url: logo,
        contact_phone: f.contact_phone.trim() || null, contact_email: f.contact_email.trim() || null, address: f.address.trim() || null,
      });
      toast.success(t("edu.set.saved"));
      router.refresh();
      window.location.reload(); // header/sidebar read the center once; reload keeps them in sync
    } catch (err) {
      setError(errorText(err));
      setBusy(false);
    }
  };

  return (
    <div className="max-w-2xl">
      <PageHeader icon="Settings" title={t("edu.set.title")} />
      <ErrorBox message={error} />
      <form onSubmit={save} className="card space-y-5 p-5 sm:p-6">
        <div className="flex flex-wrap items-center gap-4">
          <CenterLogo src={logo} name={f.name} size={72} />
          <label className="btn-ghost focusable cursor-pointer">
            <ImagePlus className="h-4 w-4" /> {t("edu.set.changeLogo")}
            <input type="file" accept="image/png,image/jpeg,image/webp,image/gif" className="sr-only" onChange={async (e) => {
              const file = e.target.files?.[0];
              if (!file) return;
              try { setLogo((await eduApi.uploadLogo(file)).url); } catch (err) { setError(errorText(err)); }
            }} />
          </label>
        </div>
        <Field label={t("edu.ap.name")}><input required minLength={3} maxLength={120} className={inputCls} value={f.name} onChange={set("name")} /></Field>
        <Field label={t("edu.tf.desc")}><textarea rows={4} maxLength={2000} className={inputCls} value={f.description} onChange={set("description")} /></Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t("edu.ap.phone")}><input maxLength={32} className={inputCls} value={f.contact_phone} onChange={set("contact_phone")} /></Field>
          <Field label="Email"><input type="email" className={inputCls} value={f.contact_email} onChange={set("contact_email")} /></Field>
        </div>
        <Field label={t("edu.ap.address")}><input maxLength={255} className={inputCls} value={f.address} onChange={set("address")} /></Field>
        <div className="flex justify-end"><button className="btn-primary focusable" disabled={busy}>{busy ? t("edu.saving") : t("edu.set.save")}</button></div>
      </form>
    </div>
  );
}
