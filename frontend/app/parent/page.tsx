"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight, CalendarClock, ShieldCheck } from "lucide-react";
import { useConfirm, useToast } from "@/components/admin/AdminProviders";
import { LinkBadge, RelationSelect, relationLabel } from "@/components/education/guardian";
import { ErrorBox, Field, RowsSkeleton, inputCls, stagger } from "@/components/education/ui";
import { useLanguage } from "@/components/providers/LanguageProvider";
import { Avatar } from "@/components/ui/Avatar";
import { EmptyState } from "@/components/ui/EmptyState";
import { PageHeader } from "@/components/ui/PageHeader";
import { useAsync } from "@/lib/hooks/useAsync";
import { dateTime, eduApi, errorText, type Relationship } from "@/lib/educationApi";

export default function ParentHome() {
  const { t } = useLanguage();
  const toast = useToast();
  const confirm = useConfirm();
  const kids = useAsync(() => eduApi.children(), []);
  const [code, setCode] = useState("");
  const [relation, setRelation] = useState<Relationship>("mother");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const link = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await eduApi.redeemCode(code.trim(), relation);
      toast.success(t("edu.pa.requested"));
      setCode("");
      kids.reload();
    } catch (err) {
      setError(errorText(err));
    }
    setBusy(false);
  };
  const unlink = async (linkId: string) => {
    if (!(await confirm({ title: t("edu.pa.unlinkTitle"), message: t("edu.pa.unlinkMsg"), confirmLabel: t("edu.pa.unlink"), danger: true }))) return;
    try {
      await eduApi.guardianRevoke(linkId);
      toast.success(t("edu.pa.unlinked"));
      kids.reload();
    } catch (err) {
      toast.error(errorText(err));
    }
  };

  return (
    <div className="mx-auto w-full max-w-4xl">
      <PageHeader icon="Users" title={t("edu.pa.title")} description={t("edu.pa.sub")} />
      <ErrorBox message={kids.error} />
      {kids.loading && !kids.data ? <RowsSkeleton rows={2} /> : kids.data && kids.data.length === 0 ? (
        <EmptyState icon="Users" title={t("edu.pa.noChildren")} description={t("edu.pa.noChildrenHint")} />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {kids.data?.map((k, i) => (
            <article key={k.link_id} className="card edu-rise p-5" style={stagger(i)}>
              <div className="flex items-start gap-3">
                <Avatar name={k.name} src={k.avatar_url} className="h-12 w-12 rounded-full" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-lg font-bold text-ink">{k.name ?? "—"}</p>
                  <p className="text-sm text-muted">{relationLabel(t, k.relationship)}{k.centers.length ? ` · ${k.centers.join(", ")}` : ""}</p>
                </div>
                <LinkBadge status={k.status} />
              </div>
              {k.status === "active" ? (
                <>
                  <p className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted">
                    <span>{t("edu.pa.stats", { n: k.tests_completed ?? 0 })}</span>
                    {k.average_percentage !== null && <span>{t("edu.pa.avg", { v: k.average_percentage })}</span>}
                  </p>
                  {k.next_exam && <p className="mt-1 flex items-center gap-1.5 text-sm text-ink"><CalendarClock className="h-4 w-4 text-primary" aria-hidden /> {t("edu.pa.next", { date: dateTime(k.next_exam) })}</p>}
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
                    <Link href={`/parent/children/${k.student_id}`} className="btn-primary focusable">{t("edu.pa.open")} <ArrowRight className="h-4 w-4" aria-hidden /></Link>
                    <button type="button" className="focusable rounded text-sm text-red-500 hover:underline" onClick={() => unlink(k.link_id)}>{t("edu.pa.unlink")}</button>
                  </div>
                </>
              ) : (
                <div className="mt-4 flex justify-end">
                  <button type="button" className="focusable rounded text-sm text-red-500 hover:underline" onClick={() => unlink(k.link_id)}>{t("edu.cancel")}</button>
                </div>
              )}
            </article>
          ))}
        </div>
      )}

      <section className="card mt-8 p-5 sm:p-6">
        <h2 className="text-lg font-bold text-ink">{t("edu.pa.addTitle")}</h2>
        <p className="mt-1 flex items-start gap-2 text-sm text-muted"><ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-green-600" aria-hidden /> {t("edu.pa.consent")}</p>
        <form onSubmit={link} className="mt-4 grid gap-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
          <Field label={t("edu.pa.code")}><input required minLength={4} maxLength={16} autoComplete="off" className={`${inputCls} font-mono uppercase tracking-widest`} value={code} onChange={(e) => setCode(e.target.value)} placeholder={t("edu.pa.codePh")} /></Field>
          <Field label={t("edu.pa.relation")}><RelationSelect value={relation} onChange={setRelation} /></Field>
          <button type="submit" className="btn-primary focusable" disabled={busy || code.trim().length < 4}>{t("edu.pa.link")}</button>
        </form>
        <div className="mt-3"><ErrorBox message={error} /></div>
      </section>
    </div>
  );
}
