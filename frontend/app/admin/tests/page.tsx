"use client";

import { FormEvent, useEffect, useState } from "react";
import Link from "next/link";
import { adminFetch, AdminApiError } from "@/lib/adminApi";

interface TestRow {
  id: string;
  name: string;
  status: string;
  price_type: string;
}

export default function AdminTestsPage() {
  const [tests, setTests] = useState<TestRow[]>([]);
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);

  async function load() {
    setTests(await adminFetch<TestRow[]>("/admin/tests"));
  }

  useEffect(() => {
    load().catch((e: unknown) =>
      setError(e instanceof AdminApiError ? e.message : "Noma'lum xatolik")
    );
  }, []);

  async function createTest(e: FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    try {
      await adminFetch("/admin/tests", { method: "POST", body: JSON.stringify({ name }) });
      setName("");
      await load();
    } catch (err) {
      setError(err instanceof AdminApiError ? err.message : "Noma'lum xatolik");
    }
  }

  return (
    <div>
      <h1 className="mb-6 text-2xl font-semibold">Testlar</h1>
      <form onSubmit={createTest} className="mb-6 flex gap-2">
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Yangi test nomi"
          className="flex-1 rounded border border-line px-3 py-2"
        />
        <button className="rounded-xl bg-primary px-4 font-semibold text-on-primary">Yaratish</button>
      </form>
      {error && <p className="mb-4 text-red-600">{error}</p>}
      <table className="w-full border-collapse text-sm">
        <thead>
          <tr className="border-b text-left text-muted">
            <th className="py-2">Nomi</th>
            <th>Holat</th>
            <th>Narx turi</th>
          </tr>
        </thead>
        <tbody>
          {tests.map((t) => (
            <tr key={t.id} className="border-b">
              <td className="py-2">
                <Link href={`/admin/tests/${t.id}`} className="text-brand hover:underline">
                  {t.name}
                </Link>
              </td>
              <td>{t.status}</td>
              <td>{t.price_type}</td>
            </tr>
          ))}
          {tests.length === 0 && (
            <tr>
              <td colSpan={3} className="py-4 text-center text-muted">
                Hali test yo&apos;q
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}
