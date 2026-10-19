"use client";

import { FormEvent, useEffect, useState } from "react";
import { adminFetch, AdminApiError } from "@/lib/adminApi";

interface SettingsValues {
  rw_hard_threshold: number;
  math_hard_threshold: number;
  ai_model_name: string;
  [key: string]: unknown;
}

export default function AdminSettingsPage() {
  const [values, setValues] = useState<SettingsValues | null>(null);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    adminFetch<{ values: SettingsValues }>("/admin/settings")
      .then((r) => setValues(r.values))
      .catch((e: unknown) =>
        setError(e instanceof AdminApiError ? e.message : "Noma'lum xatolik")
      );
  }, []);

  async function save(e: FormEvent) {
    e.preventDefault();
    if (!values) return;
    try {
      const res = await adminFetch<{ values: SettingsValues }>("/admin/settings", {
        method: "PUT",
        body: JSON.stringify({ values }),
      });
      setValues(res.values);
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    } catch (e) {
      setError(e instanceof AdminApiError ? e.message : "Noma'lum xatolik");
    }
  }

  if (error) return <p className="text-red-600">{error}</p>;
  if (!values) return <p className="text-gray-500">Yuklanmoqda...</p>;

  return (
    <div>
      <h1 className="mb-6 text-2xl font-semibold">Sozlamalar</h1>
      <form onSubmit={save} className="flex max-w-sm flex-col gap-4">
        <label className="flex flex-col gap-1 text-sm">
          R&amp;W qiyin modul chegarasi (27 tadan)
          <input
            type="number"
            value={values.rw_hard_threshold}
            onChange={(e) =>
              setValues({ ...values, rw_hard_threshold: Number(e.target.value) })
            }
            className="rounded border border-gray-300 px-2 py-1"
          />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          Math qiyin modul chegarasi (22 tadan)
          <input
            type="number"
            value={values.math_hard_threshold}
            onChange={(e) =>
              setValues({ ...values, math_hard_threshold: Number(e.target.value) })
            }
            className="rounded border border-gray-300 px-2 py-1"
          />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          AI model nomi
          <input
            value={values.ai_model_name}
            onChange={(e) => setValues({ ...values, ai_model_name: e.target.value })}
            className="rounded border border-gray-300 px-2 py-1"
          />
        </label>
        <button className="w-fit rounded bg-brand px-4 py-2 text-white">Saqlash</button>
        {saved && <p className="text-sm text-green-600">Saqlandi</p>}
      </form>
    </div>
  );
}
