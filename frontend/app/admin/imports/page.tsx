"use client";

import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { adminFetch, adminUpload, AdminApiError } from "@/lib/adminApi";

interface TestRow {
  id: string;
  name: string;
  status: string;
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

export default function AdminImportsPage() {
  const router = useRouter();
  const [tests, setTests] = useState<TestRow[]>([]);
  const [modules, setModules] = useState<ModuleRow[]>([]);
  const [testId, setTestId] = useState("");
  const [moduleId, setModuleId] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [imports, setImports] = useState<ImportRow[]>([]);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    adminFetch<TestRow[]>("/admin/tests").then(setTests).catch(() => undefined);
    adminFetch<ImportRow[]>("/admin/imports").then(setImports).catch(() => undefined);
  }, []);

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

  async function upload(e: FormEvent) {
    e.preventDefault();
    if (!testId || !file) {
      setError("Test va faylni tanlang");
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
    <div>
      <h1 className="mb-2 text-2xl font-semibold">AI import</h1>
      <p className="mb-6 text-sm text-gray-500">
        .docx yuklang — tizim savollarni qoida asosida (va kerak bo&apos;lsa AI yordamida)
        qoralama sifatida ajratadi. Keyin har bir savolni ko&apos;rib chiqib
        tasdiqlaysiz yoki rad etasiz.
      </p>

      <form onSubmit={upload} className="mb-8 flex flex-wrap items-end gap-3 rounded-lg border border-gray-200 p-4">
        <div>
          <label className="block text-xs text-gray-500">Test</label>
          <select
            value={testId}
            onChange={(e) => setTestId(e.target.value)}
            className="rounded border border-gray-300 px-2 py-1"
          >
            <option value="">Tanlang</option>
            {tests.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name} ({t.status})
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-xs text-gray-500">Modul</label>
          <select
            value={moduleId}
            onChange={(e) => setModuleId(e.target.value)}
            disabled={modules.length === 0}
            className="rounded border border-gray-300 px-2 py-1 disabled:opacity-50"
          >
            {modules.length === 0 && <option>Avval test tanlang</option>}
            {modules.map((m) => (
              <option key={m.id} value={m.id}>
                {m.section.toUpperCase()} {m.stage}-bosqich ({m.difficulty})
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-xs text-gray-500">.docx fayl</label>
          <input
            type="file"
            accept=".docx"
            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
            className="text-sm"
          />
        </div>
        <button
          type="submit"
          disabled={uploading}
          className="rounded bg-brand px-4 py-1.5 text-white disabled:opacity-50"
        >
          {uploading ? "Yuklanmoqda..." : "Yuklash"}
        </button>
      </form>

      {error && <p className="mb-4 text-red-600">{error}</p>}

      <table className="w-full text-sm">
        <thead>
          <tr className="border-b text-left text-gray-500">
            <th className="py-2">Fayl</th>
            <th>Holat</th>
            <th>Sana</th>
          </tr>
        </thead>
        <tbody>
          {imports.map((imp) => (
            <tr key={imp.id} className="border-b">
              <td className="py-2">
                <Link href={`/admin/imports/${imp.id}`} className="text-brand hover:underline">
                  {imp.original_filename}
                </Link>
              </td>
              <td>{imp.status}</td>
              <td>{new Date(imp.created_at).toLocaleString("uz-UZ")}</td>
            </tr>
          ))}
          {imports.length === 0 && (
            <tr>
              <td colSpan={3} className="py-4 text-center text-gray-400">
                Hali import yo&apos;q
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}
