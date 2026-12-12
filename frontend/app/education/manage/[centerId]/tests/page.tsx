"use client";

import { useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { Plus } from "lucide-react";
import { ErrorBox, Pager, RowsSkeleton, StatusBadge, inputCls } from "@/components/education/ui";
import { useLanguage } from "@/components/providers/LanguageProvider";
import { EmptyState } from "@/components/ui/EmptyState";
import { PageHeader } from "@/components/ui/PageHeader";
import { useAsync } from "@/lib/hooks/useAsync";
import { eduApi } from "@/lib/educationApi";

const PAGE = 15;

export default function TestsPage() {
  const { t } = useLanguage();
  const { centerId } = useParams<{ centerId: string }>();
  const [status, setStatus] = useState("");
  const [q, setQ] = useState("");
  const [offset, setOffset] = useState(0);
  const { data, loading, error } = useAsync(() => eduApi.tests(centerId, { status: status || undefined, q: q || undefined, limit: PAGE, offset }), [centerId, status, q, offset]);
  const base = `/education/manage/${centerId}/tests`;

  return (
    <div>
      <PageHeader icon="ClipboardList" title={t("edu.ts.title")} actions={<Link href={`${base}/new`} className="btn-primary focusable"><Plus className="h-4 w-4" /> {t("edu.ts.create")}</Link>} />
      <ErrorBox message={error} />
      <div className="mb-4 flex flex-wrap gap-3">
        <input className={`${inputCls} max-w-xs`} placeholder={t("edu.ts.searchPh")} aria-label={t("edu.qs.search")} value={q} onChange={(e) => { setOffset(0); setQ(e.target.value); }} />
        <select className={`${inputCls} max-w-[200px]`} aria-label={t("edu.ts.state")} value={status} onChange={(e) => { setOffset(0); setStatus(e.target.value); }}>
          <option value="">{t("edu.ts.allStates")}</option><option value="draft">{t("edu.status.draft")}</option><option value="published">{t("edu.status.published")}</option><option value="archived">{t("edu.status.archived")}</option>
        </select>
      </div>
      {loading && !data ? <RowsSkeleton /> : data && data.items.length === 0 ? (
        <EmptyState icon="ClipboardList" image="/images/oylanib-turgan-2.png" title={t("edu.ts.none")} description={t("edu.ts.noneHint")} action={<Link href={`${base}/new`} className="btn-primary focusable mt-2">{t("edu.ts.create")}</Link>} />
      ) : (
        <div className="card divide-y divide-line">
          {data?.items.map((it) => (
            <Link key={it.id} href={`${base}/${it.id}`} className="focusable flex flex-wrap items-center justify-between gap-3 px-5 py-4 hover:bg-card-hover">
              <span className="min-w-0"><span className="block truncate font-semibold text-ink">{it.title}</span><span className="block text-sm text-muted">{t("edu.ts.line", { q: it.question_count, m: it.duration_minutes })}{it.subject ? ` · ${it.subject}` : ""}</span></span>
              <StatusBadge status={it.status} />
            </Link>
          ))}
        </div>
      )}
      {data && <Pager total={data.total} limit={PAGE} offset={offset} onChange={setOffset} />}
    </div>
  );
}
