"use client";

import { AdminPage, tdClass, thClass } from "@/components/admin/AdminPage";
import { LoadMore } from "@/components/admin/LoadMore";
import { EmptyState } from "@/components/ui/EmptyState";
import { Skeleton } from "@/components/ui/Skeleton";
import { adminAudit, PAGE_SIZE } from "@/lib/adminCatalogApi";
import { describeAction, timeAgo } from "@/lib/auditLabels";
import { usePaged } from "@/lib/hooks/usePaged";

/** A short readable summary of what changed, from the before/after snapshots. */
function summary(before: Record<string, unknown>, after: Record<string, unknown>): string {
  const keys = Object.keys(after).length ? Object.keys(after) : Object.keys(before);
  return keys
    .slice(0, 3)
    .map((key) => {
      const was = before[key];
      const now = after[key];
      return was !== undefined && now !== undefined && was !== now ? `${key}: ${was} → ${now}` : `${key}: ${now ?? was}`;
    })
    .join(" · ");
}

export default function AdminAuditPage() {
  const list = usePaged((offset) => adminAudit.list({ offset }), PAGE_SIZE, []);

  return (
    <AdminPage
      icon="ScrollText"
      title="Harakatlar jurnali"
      description="Admin va muharrirlar qilgan barcha o'zgarishlar: kim, nima va qachon."
      error={list.error}
    >
      {list.loading ? (
        <Skeleton className="h-64 w-full rounded-2xl" />
      ) : list.items.length === 0 ? (
        <EmptyState icon="ScrollText" title="Jurnal bo'sh" description="Birinchi o'zgarishdan keyin shu yerda ko'rinadi." />
      ) : (
        <div className="card overflow-x-auto">
          <table className="w-full min-w-[760px]">
            <thead>
              <tr className="border-b border-line">
                <th scope="col" className={thClass}>Qachon</th>
                <th scope="col" className={thClass}>Kim</th>
                <th scope="col" className={thClass}>Nima qildi</th>
                <th scope="col" className={thClass}>Tafsilot</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {list.items.map((entry) => (
                <tr key={entry.id} className="hover:bg-card-hover">
                  <td className={`${tdClass} whitespace-nowrap text-muted`} title={new Date(entry.created_at).toLocaleString("uz-UZ")}>
                    {timeAgo(entry.created_at)}
                  </td>
                  <td className={`${tdClass} font-medium text-ink`}>{entry.actor_name ?? "Noma'lum"}</td>
                  <td className={`${tdClass} text-ink`}>{describeAction(entry.action)}</td>
                  <td className={`${tdClass} max-w-xs truncate text-sm text-muted`}>{summary(entry.before, entry.after) || "—"}</td>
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
