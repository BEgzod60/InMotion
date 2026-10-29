"use client";

import { useState } from "react";
import Link from "next/link";
import { AdminPage, inputClass, tdClass, thClass } from "@/components/admin/AdminPage";
import { LoadMore } from "@/components/admin/LoadMore";
import { EmptyState } from "@/components/ui/EmptyState";
import { Skeleton } from "@/components/ui/Skeleton";
import { adminResults, adminTests, PAGE_SIZE } from "@/lib/adminCatalogApi";
import { useAsync } from "@/lib/hooks/useAsync";
import { usePaged } from "@/lib/hooks/usePaged";

export default function AdminResultsPage() {
  const [testId, setTestId] = useState("");
  const [status, setStatus] = useState("");
  const tests = useAsync(() => adminTests.list(), []);
  const list = usePaged(
    (offset) => adminResults.list({ test_id: testId, status, offset }),
    PAGE_SIZE,
    [testId, status],
  );

  return (
    <AdminPage
      icon="TrendingUp"
      title="Natijalar"
      description="Talabalarning imtihon urinishlari va ballari. Ballni bossangiz, batafsil natija ochiladi."
      error={list.error}
    >
      <div className="mb-6 flex flex-wrap gap-3">
        <select
          value={testId}
          onChange={(e) => setTestId(e.target.value)}
          aria-label="Imtihon bo'yicha"
          className={`${inputClass} min-w-[240px]`}
        >
          <option value="">Barcha imtihonlar</option>
          {(tests.data ?? []).map((test) => (
            <option key={test.id} value={test.id}>
              {test.name}
            </option>
          ))}
        </select>
        <select value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Holat bo'yicha" className={inputClass}>
          <option value="">Barcha holatlar</option>
          <option value="in_progress">Davom etmoqda</option>
          <option value="completed">Yakunlangan</option>
        </select>
      </div>

      {list.loading ? (
        <Skeleton className="h-64 w-full rounded-2xl" />
      ) : list.items.length === 0 ? (
        <EmptyState icon="TrendingUp" title="Natija topilmadi" description="Filtrni o'zgartirib ko'ring." />
      ) : (
        <div className="card overflow-x-auto">
          <table className="w-full min-w-[820px]">
            <thead>
              <tr className="border-b border-line">
                <th scope="col" className={thClass}>Talaba</th>
                <th scope="col" className={thClass}>Imtihon</th>
                <th scope="col" className={thClass}>Holat</th>
                <th scope="col" className={thClass}>R&amp;W</th>
                <th scope="col" className={thClass}>Math</th>
                <th scope="col" className={thClass}>Jami</th>
                <th scope="col" className={thClass}>Sana</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {list.items.map((result) => (
                <tr key={result.attempt_id} className="hover:bg-card-hover">
                  <td className={`${tdClass} font-medium text-ink`}>{result.user_name ?? "—"}</td>
                  <td className={`${tdClass} text-muted`}>{result.test_name}</td>
                  <td className={tdClass}>
                    <span
                      className={`inline-flex whitespace-nowrap rounded-full px-3 py-1 text-sm font-semibold ${
                        result.status === "completed" ? "tint-green" : "tint-amber"
                      }`}
                    >
                      {result.status === "completed" ? "Yakunlangan" : "Davom etmoqda"}
                    </span>
                  </td>
                  <td className={`${tdClass} text-muted`}>{result.score_rw ?? "—"}</td>
                  <td className={`${tdClass} text-muted`}>{result.score_math ?? "—"}</td>
                  <td className={`${tdClass} font-bold text-primary`}>
                    {result.total_score != null ? (
                      <Link href={`/result/${result.attempt_id}`} className="focusable rounded hover:underline">
                        {result.total_score}
                      </Link>
                    ) : (
                      "—"
                    )}
                  </td>
                  <td className={`${tdClass} text-muted`}>{new Date(result.started_at).toLocaleDateString("uz-UZ")}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <LoadMore hasMore={list.hasMore} loading={list.loadingMore} onClick={list.loadMore} shown={list.items.length} />
        </div>
      )}
    </AdminPage>
  );
}
