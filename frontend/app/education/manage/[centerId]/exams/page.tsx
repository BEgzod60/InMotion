"use client";

import { useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { CalendarClock, Plus, Users } from "lucide-react";
import { useToast } from "@/components/admin/AdminProviders";
import { ErrorBox, Field, Modal, PHASE, RowsSkeleton, inputCls, stagger } from "@/components/education/ui";
import { useLanguage } from "@/components/providers/LanguageProvider";
import { EmptyState } from "@/components/ui/EmptyState";
import { PageHeader } from "@/components/ui/PageHeader";
import { useAsync } from "@/lib/hooks/useAsync";
import { useCenter } from "@/components/education/CenterContext";
import { dateTime, eduApi, errorText, isManager } from "@/lib/educationApi";

function CreateExam({ centerId, onClose, onDone }: { centerId: string; onClose: () => void; onDone: () => void }) {
  const toast = useToast();
  const { t } = useLanguage();
  const center = useCenter();
  const tests = useAsync(() => eduApi.tests(centerId, { status: "published", limit: 100 }), [centerId]);
  const groups = useAsync(() => eduApi.groups(centerId), [centerId]);
  const [testId, setTestId] = useState("");
  const [title, setTitle] = useState("");
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [whole, setWhole] = useState(isManager(center.my_role));
  const [picked, setPicked] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await eduApi.createExam(centerId, {
        center_test_id: testId, title: title.trim() || undefined,
        start_at: new Date(start).toISOString(), end_at: new Date(end).toISOString(),
        group_ids: whole ? null : picked,
      });
      toast.success(t("edu.xm.announced"));
      onDone();
      onClose();
    } catch (err) {
      setError(errorText(err));
      setBusy(false);
    }
  };
  const valid = testId && start && end && (whole || picked.length > 0);

  return (
    <Modal title={t("edu.xm.createTitle")} onClose={onClose} wide>
      <ErrorBox message={error} />
      <form onSubmit={submit} className="space-y-4">
        <Field label={t("edu.xm.test")}>
          <select required className={inputCls} value={testId} onChange={(e) => setTestId(e.target.value)}>
            <option value="">{t("edu.xm.pickTest")}</option>
            {tests.data?.items.map((it) => <option key={it.id} value={it.id}>{t("edu.xm.testOpt", { title: it.title, q: it.question_count, m: it.duration_minutes })}</option>)}
          </select>
        </Field>
        <Field label={t("edu.xm.nameOpt")}><input className={inputCls} maxLength={255} value={title} onChange={(e) => setTitle(e.target.value)} placeholder={t("edu.xm.nameHint")} /></Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t("edu.xm.begin")}><input required type="datetime-local" className={inputCls} value={start} onChange={(e) => setStart(e.target.value)} /></Field>
          <Field label={t("edu.xm.endLbl")} hint={t("edu.xm.endHint")}><input required type="datetime-local" className={inputCls} value={end} onChange={(e) => setEnd(e.target.value)} /></Field>
        </div>
        <fieldset>
          <legend className="mb-2 text-sm font-medium text-ink">{t("edu.xm.forWhom")}</legend>
          {isManager(center.my_role) && (
            <label className="mb-2 flex cursor-pointer items-center gap-2.5 text-sm text-ink">
              <input type="checkbox" className="h-4 w-4 accent-[rgb(var(--primary))]" checked={whole} onChange={(e) => setWhole(e.target.checked)} /> {t("edu.xm.wholeCenter")}
            </label>
          )}
          {!whole && (
            <ul className="max-h-44 divide-y divide-line overflow-y-auto rounded-xl border border-line">
              {groups.data?.filter((g) => g.status === "active").map((g) => (
                <li key={g.id}><label className="flex cursor-pointer items-center gap-3 px-3.5 py-2.5 hover:bg-card-hover"><input type="checkbox" className="h-4 w-4 accent-[rgb(var(--primary))]" checked={picked.includes(g.id)} onChange={() => setPicked((l) => (l.includes(g.id) ? l.filter((x) => x !== g.id) : [...l, g.id]))} /><span className="text-sm text-ink">{g.name} <span className="text-muted">{t("edu.xm.groupLine", { n: g.student_count })}</span></span></label></li>
              ))}
              {groups.data?.length === 0 && <li className="p-3 text-sm text-muted">{t("edu.xm.noGroups")}</li>}
            </ul>
          )}
        </fieldset>
        <div className="flex justify-end gap-2"><button type="button" className="btn-ghost focusable" onClick={onClose}>{t("edu.cancel")}</button><button className="btn-primary focusable" disabled={busy || !valid}>{busy ? t("edu.xm.publishing") : t("edu.xm.publish")}</button></div>
      </form>
    </Modal>
  );
}

export default function ExamsPage() {
  const { t } = useLanguage();
  const { centerId } = useParams<{ centerId: string }>();
  const [creating, setCreating] = useState(false);
  const { data, loading, error, reload } = useAsync(() => eduApi.exams(centerId), [centerId]);

  return (
    <div>
      <PageHeader icon="Clock" title={t("edu.xm.title")} description={t("edu.xm.sub")} actions={<button type="button" className="btn-primary focusable" onClick={() => setCreating(true)}><Plus className="h-4 w-4" /> {t("edu.xm.announceBtn")}</button>} />
      <ErrorBox message={error} />
      {loading && !data ? <RowsSkeleton /> : data?.length === 0 ? (
        <EmptyState icon="Clock" title={t("edu.xm.none")} description={t("edu.xm.noneHint")} />
      ) : (
        <div className="space-y-3">
          {data?.map((e, i) => (
            <Link key={e.id} href={`/education/manage/${centerId}/exams/${e.id}`} className="card edu-rise edu-lift focusable flex flex-wrap items-center justify-between gap-3 p-5" style={stagger(i)}>
              <span className="min-w-0">
                <span className="flex items-center gap-2 font-bold text-ink">
                  {e.phase === "live" && <span className="edu-live-dot h-2.5 w-2.5 rounded-full bg-green-500" aria-hidden />}
                  <span className="truncate">{e.title}</span>
                </span>
                <span className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted">
                  <span className="flex items-center gap-1"><CalendarClock className="h-4 w-4" />{dateTime(e.start_at)} → {dateTime(e.end_at)}</span>
                  <span className="flex items-center gap-1"><Users className="h-4 w-4" />{t("edu.xm.participants", { n: e.participant_count })}</span>
                </span>
              </span>
              <span className={`rounded-full px-3 py-1 text-xs font-bold ${PHASE[e.phase].cls}`}>{t(PHASE[e.phase].key)}</span>
            </Link>
          ))}
        </div>
      )}
      {creating && <CreateExam centerId={centerId} onClose={() => setCreating(false)} onDone={reload} />}
    </div>
  );
}
