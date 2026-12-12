"use client";

import { FormEvent, useEffect, useState } from "react";
import { AdminPage, Field, inputClass } from "@/components/admin/AdminPage";
import { useToast } from "@/components/admin/AdminProviders";
import { Skeleton } from "@/components/ui/Skeleton";
import { adminFetch, errorMessage } from "@/lib/adminApi";

interface SettingsValues {
  rw_hard_threshold: number;
  math_hard_threshold: number;
  ai_model_name: string;
  [key: string]: unknown;
}

export default function AdminSettingsPage() {
  const toast = useToast();
  const [values, setValues] = useState<SettingsValues | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    adminFetch<{ values: SettingsValues }>("/admin/settings")
      .then((r) => setValues(r.values))
      .catch((e: unknown) => setError(errorMessage(e)));
  }, []);

  async function save(e: FormEvent) {
    e.preventDefault();
    if (!values) return;
    setSaving(true);
    try {
      const res = await adminFetch<{ values: SettingsValues }>("/admin/settings", {
        method: "PUT",
        body: JSON.stringify({ values }),
      });
      setValues(res.values);
      toast.success("Sozlamalar saqlandi.");
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <AdminPage
      icon="Settings"
      title="Sozlamalar"
      description="Adaptiv testning qiyinlik chegaralari va AI modeli."
      error={error}
    >
      {!values ? (
        !error && <Skeleton className="h-72 w-full max-w-2xl rounded-2xl" />
      ) : (
        <form onSubmit={save} className="card grid max-w-2xl gap-6 p-7">
          <Field
            label="Reading & Writing: qiyin modul chegarasi"
            hint="Birinchi modulda shuncha (27 tadan) to'g'ri javob bergan talaba 2-bosqichda qiyin modulga o'tadi."
          >
            <input
              type="number"
              min={0}
              max={27}
              value={values.rw_hard_threshold}
              onChange={(e) => setValues({ ...values, rw_hard_threshold: Number(e.target.value) })}
              className={inputClass}
            />
          </Field>
          <Field
            label="Mathematics: qiyin modul chegarasi"
            hint="Xuddi shunday, 22 ta savoldan."
          >
            <input
              type="number"
              min={0}
              max={22}
              value={values.math_hard_threshold}
              onChange={(e) => setValues({ ...values, math_hard_threshold: Number(e.target.value) })}
              className={inputClass}
            />
          </Field>
          <Field label="AI model nomi" hint="Savollarni import qilish va tushuntirish yozish uchun ishlatiladi.">
            <input
              value={values.ai_model_name}
              onChange={(e) => setValues({ ...values, ai_model_name: e.target.value })}
              className={inputClass}
            />
          </Field>
          <div>
            <button type="submit" disabled={saving} className="btn-primary focusable h-11 px-6 text-base">
              {saving ? "Saqlanmoqda…" : "Saqlash"}
            </button>
          </div>
        </form>
      )}

      <div className="card mt-6 max-w-2xl p-7">
        <h3 className="text-base font-bold text-ink">Xavfsizlik: Google Authenticator (2FA)</h3>
        <p className="mt-1 text-sm text-muted">
          Admin panelga kirishda ikki bosqichli autentifikatsiya (Google Authenticator) majburiy ravishda faollashtirilgan.
        </p>
        <div className="mt-4 flex items-center justify-between rounded-xl border border-line bg-bg p-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-500">
              <span className="h-3 w-3 rounded-full bg-emerald-500 animate-pulse" />
            </div>
            <div>
              <p className="text-sm font-semibold text-ink">2FA Himoyasi Faol</p>
              <p className="text-xs text-muted">Google Authenticator orqali xavfsiz himoyalangan</p>
            </div>
          </div>
        </div>
      </div>
    </AdminPage>
  );
}
