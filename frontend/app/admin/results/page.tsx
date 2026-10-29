"use client";

import { useState } from "react";
import Link from "next/link";
import { AdminPage, inputClass } from "@/components/admin/AdminPage";
import { Skeleton } from "@/components/ui/Skeleton";
import { adminResults, adminTests } from "@/lib/adminCatalogApi";
import { useAsync } from "@/lib/hooks/useAsync";

export default function AdminResultsPage() {
  const [testId, setTestId] = useState("");
  const [status, setStatus] = useState("");
  const tests = useAsync(() => adminTests.list(), []);
  const list = useAsync(() => adminResults.list({ test_id: testId, status }), [testId, status]);

  return (
    <AdminPage
      icon="TrendingUp"
      title="Natijalar"
      description="Talabalarning imtihon urinishlari va ballari."
    >
      <div className="mb-5 flex flex-wrap gap-3">
        <select
          value={testId}
          onChange={(e) => setTestId(e.target.value)}
          aria-label="Test bo'yicha filtr"
          className={`${inputClass} min-w-[220px]`}
        >
          <option value="">Barcha testlar</option>
          {(tests.data ?? []).map((test) => (
            <option key={test.id} value={test.id}>
              {test.name}
            </option>
          ))}
        </select>
        <select
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          aria-label="Holat bo'yicha filtr"
          className={inputClass}
        >
          <option value="">Barcha holatlar</option>
          <option value="in_progress">Davom etmoqda</option>
          <option value="completed">Yakunlangan</option>
        </select>
      </div>

      {list.loading ? (
        <Skeleton className="h-64 w-full rounded-2xl" />
      ) : (
        <div className="card overflow-x-auto">
          <table className="w-full min-w-[760px] text-sm">
            <thead>
              <tr className="border-b border-line text-left text-xs uppercase tracking-wide text-muted">
                <th scope="col" className="px-4 py-3 font-semibold">Talaba</th>
                <th scope="col" className="px-4 py-3 font-semibold">Test</th>
                <th scope="col" className="px-4 py-3 font-semibold">Holat</th>
                <th scope="col" className="px-4 py-3 font-semibold">R&amp;W</th>
                <th scope="col" className="px-4 py-3 font-semibold">Math</th>
                <th scope="col" className="px-4 py-3 font-semibold">Jami</th>
                <th scope="col" className="px-4 py-3 font-semibold">Sana</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {(list.data ?? []).map((result) => (
                <tr key={result.attempt_id} className="hover:bg-card-hover">
                  <td className="px-4 py-3 text-ink">{result.user_name ?? "—"}</td>
                  <td className="px-4 py-3 text-muted">{result.test_name}</td>
                  <td className="px-4 py-3">
                    <span
                      className={`chip ${result.status === "completed" ? "text-primary" : "text-gold"}`}
                    >
                      {result.status === "completed" ? "Yakunlangan" : "Davom etmoqda"}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-muted">{result.score_rw ?? "—"}</td>
                  <td className="px-4 py-3 text-muted">{result.score_math ?? "—"}</td>
                  <td className="px-4 py-3 font-semibold text-primary">
                    {result.total_score != null ? (
                      <Link href={`/result/${result.attempt_id}`} className="hover:underline">
                        {result.total_score}
                      </Link>
                    ) : (
                      "—"
                    )}
                  </td>
                  <td className="px-4 py-3 text-muted">
                    {new Date(result.started_at).toLocaleDateString("uz-UZ")}
                  </td>
                </tr>
              ))}
              {(list.data ?? []).length === 0 && (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-muted">
                    Natija topilmadi.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </AdminPage>
  );
}
