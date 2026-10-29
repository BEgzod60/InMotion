"use client";

import { useCallback, useEffect, useState } from "react";
import { adminFetch, AdminApiError } from "@/lib/adminApi";

interface QuestionRow {
  id: string;
  prompt: string;
  domain: string | null;
  difficulty: number | null;
  correct_rate: number | null;
  median_time_ms: number | null;
  attempts_count: number;
}

export default function QuestionBankPage() {
  const [section, setSection] = useState("");
  const [q, setQ] = useState("");
  const [rows, setRows] = useState<QuestionRow[]>([]);
  const [error, setError] = useState<string | null>(null);

  const search = useCallback(async () => {
    const params = new URLSearchParams();
    if (section) params.set("section", section);
    if (q) params.set("q", q);
    try {
      setRows(await adminFetch<QuestionRow[]>(`/admin/questions?${params.toString()}`));
    } catch (e) {
      setError(e instanceof AdminApiError ? e.message : "Noma'lum xatolik");
    }
  }, [section, q]);

  useEffect(() => {
    search();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div>
      <h1 className="mb-6 text-2xl font-semibold">Savollar banki</h1>
      <div className="mb-4 flex gap-2">
        <select
          value={section}
          onChange={(e) => setSection(e.target.value)}
          className="rounded border border-line px-2 py-1"
        >
          <option value="">Barcha bo&apos;limlar</option>
          <option value="rw">R&amp;W</option>
          <option value="math">Math</option>
        </select>
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Savol matnidan qidirish"
          className="flex-1 rounded border border-line px-2 py-1"
        />
        <button onClick={search} className="rounded-xl bg-primary px-4 font-semibold text-on-primary">
          Qidirish
        </button>
      </div>
      {error && <p className="text-red-600">{error}</p>}
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b text-left text-muted">
            <th className="py-2">Savol</th>
            <th>Domen</th>
            <th>Qiyinlik</th>
            <th>To&apos;g&apos;ri %</th>
            <th>Median vaqt</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id} className="border-b">
              <td className="py-2">{r.prompt}</td>
              <td>{r.domain ?? "—"}</td>
              <td>{r.difficulty ?? "—"}</td>
              <td>{r.correct_rate !== null ? `${Math.round(r.correct_rate * 100)}%` : "—"}</td>
              <td>
                {r.median_time_ms !== null ? `${Math.round(r.median_time_ms / 1000)}s` : "—"}
              </td>
            </tr>
          ))}
          {rows.length === 0 && (
            <tr>
              <td colSpan={5} className="py-4 text-center text-muted">
                Natija yo&apos;q
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}
