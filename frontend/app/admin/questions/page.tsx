"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Search } from "lucide-react";
import { AdminPage, inputClass, tdClass, thClass } from "@/components/admin/AdminPage";
import { LoadMore } from "@/components/admin/LoadMore";
import { EmptyState } from "@/components/ui/EmptyState";
import { Skeleton } from "@/components/ui/Skeleton";
import { adminQuestions, PAGE_SIZE } from "@/lib/adminCatalogApi";
import { usePaged } from "@/lib/hooks/usePaged";

export default function QuestionBankPage() {
  const [section, setSection] = useState("");
  const [text, setText] = useState("");
  const [q, setQ] = useState("");

  // Search as the admin types, but only once they pause.
  useEffect(() => {
    const timer = setTimeout(() => setQ(text.trim()), 300);
    return () => clearTimeout(timer);
  }, [text]);

  const list = usePaged(
    (offset) => adminQuestions.list({ q, section, offset }),
    PAGE_SIZE,
    [q, section],
  );

  return (
    <AdminPage
      icon="Brain"
      title="Savollar banki"
      description="Barcha imtihonlardagi savollar. Tahrirlash uchun savol turgan imtihonni oching."
      error={list.error}
    >
      <div className="mb-6 flex flex-wrap gap-3">
        <div className="relative min-w-[260px] flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
          <input
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Savol matnidan qidirish"
            aria-label="Savol qidirish"
            className={`${inputClass} w-full pl-10`}
          />
        </div>
        <select
          value={section}
          onChange={(e) => setSection(e.target.value)}
          aria-label="Bo'lim bo'yicha"
          className={inputClass}
        >
          <option value="">Barcha bo&apos;limlar</option>
          <option value="rw">Reading &amp; Writing</option>
          <option value="math">Mathematics</option>
        </select>
      </div>

      {list.loading ? (
        <Skeleton className="h-64 w-full rounded-2xl" />
      ) : list.items.length === 0 ? (
        <EmptyState icon="Brain" title="Savol topilmadi" description="Boshqa so'z yoki bo'limni sinab ko'ring." />
      ) : (
        <div className="card overflow-x-auto">
          <table className="w-full min-w-[820px]">
            <thead>
              <tr className="border-b border-line">
                <th scope="col" className={thClass}>Savol</th>
                <th scope="col" className={thClass}>Imtihon</th>
                <th scope="col" className={thClass}>Mavzu</th>
                <th scope="col" className={thClass}>To&apos;g&apos;ri %</th>
                <th scope="col" className={thClass}>O&apos;rtacha vaqt</th>
                <th scope="col" className={thClass}>Urinishlar</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {list.items.map((row) => (
                <tr key={row.id} className="hover:bg-card-hover">
                  <td className={`${tdClass} max-w-md`}>
                    <p className="line-clamp-2 text-ink">{row.prompt}</p>
                  </td>
                  <td className={tdClass}>
                    {row.test_id ? (
                      <Link href={`/admin/tests/${row.test_id}`} className="focusable rounded font-medium text-primary hover:underline">
                        {row.test_name}
                      </Link>
                    ) : (
                      "—"
                    )}
                  </td>
                  <td className={`${tdClass} text-muted`}>{row.domain ?? "—"}</td>
                  <td className={`${tdClass} text-muted`}>
                    {row.correct_rate !== null ? `${Math.round(row.correct_rate * 100)}%` : "—"}
                  </td>
                  <td className={`${tdClass} text-muted`}>
                    {row.median_time_ms !== null ? `${Math.round(row.median_time_ms / 1000)} s` : "—"}
                  </td>
                  <td className={`${tdClass} text-muted`}>{row.attempts_count}</td>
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
