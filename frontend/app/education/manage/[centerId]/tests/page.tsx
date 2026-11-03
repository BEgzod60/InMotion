"use client";

import { useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { Plus } from "lucide-react";
import { ErrorBox, Pager, RowsSkeleton, StatusBadge, inputCls } from "@/components/education/ui";
import { EmptyState } from "@/components/ui/EmptyState";
import { PageHeader } from "@/components/ui/PageHeader";
import { useAsync } from "@/lib/hooks/useAsync";
import { eduApi } from "@/lib/educationApi";

const PAGE = 15;

export default function TestsPage() {
  const { centerId } = useParams<{ centerId: string }>();
  const [status, setStatus] = useState("");
  const [q, setQ] = useState("");
  const [offset, setOffset] = useState(0);
  const { data, loading, error } = useAsync(() => eduApi.tests(centerId, { status: status || undefined, q: q || undefined, limit: PAGE, offset }), [centerId, status, q, offset]);
  const base = `/education/manage/${centerId}/tests`;

  return (
    <div>
      <PageHeader icon="ClipboardList" title="Testlar" actions={<Link href={`${base}/new`} className="btn-primary focusable"><Plus className="h-4 w-4" /> Test yaratish</Link>} />
      <ErrorBox message={error} />
      <div className="mb-4 flex flex-wrap gap-3">
        <input className={`${inputCls} max-w-xs`} placeholder="Nomi bo'yicha qidirish" aria-label="Qidirish" value={q} onChange={(e) => { setOffset(0); setQ(e.target.value); }} />
        <select className={`${inputCls} max-w-[200px]`} aria-label="Holat" value={status} onChange={(e) => { setOffset(0); setStatus(e.target.value); }}>
          <option value="">Barcha holatlar</option><option value="draft">Qoralama</option><option value="published">E&apos;lon qilingan</option><option value="archived">Arxivlangan</option>
        </select>
      </div>
      {loading && !data ? <RowsSkeleton /> : data && data.items.length === 0 ? (
        <EmptyState icon="ClipboardList" title="Testlar yo'q" description="Birinchi mock testingizni yarating, so'ng guruh yoki o'quvchilarga tayinlang." action={<Link href={`${base}/new`} className="btn-primary focusable mt-2">Test yaratish</Link>} />
      ) : (
        <div className="card divide-y divide-line">
          {data?.items.map((t) => (
            <Link key={t.id} href={`${base}/${t.id}`} className="focusable flex flex-wrap items-center justify-between gap-3 px-5 py-4 hover:bg-card-hover">
              <span className="min-w-0"><span className="block truncate font-semibold text-ink">{t.title}</span><span className="block text-sm text-muted">{t.question_count} ta savol · {t.duration_minutes} daqiqa{t.subject ? ` · ${t.subject}` : ""}</span></span>
              <StatusBadge status={t.status} />
            </Link>
          ))}
        </div>
      )}
      {data && <Pager total={data.total} limit={PAGE} offset={offset} onChange={setOffset} />}
    </div>
  );
}
