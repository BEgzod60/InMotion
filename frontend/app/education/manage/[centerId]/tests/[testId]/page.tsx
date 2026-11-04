"use client";

import { useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { useConfirm, useToast } from "@/components/admin/AdminProviders";
import { useCenter } from "@/components/education/CenterContext";
import { TestForm, type TestFormValue } from "@/components/education/TestForm";
import { ErrorBox, Modal, RowsSkeleton, StatusBadge } from "@/components/education/ui";
import { useLanguage } from "@/components/providers/LanguageProvider";
import { PageHeader } from "@/components/ui/PageHeader";
import { useAsync } from "@/lib/hooks/useAsync";
import { dateTime, eduApi, errorText, isManager, type CenterTest, type Group, type Member } from "@/lib/educationApi";

function AssignModal({ centerId, test, groups, onClose, onDone }: { centerId: string; test: CenterTest; groups: Group[]; onClose: () => void; onDone: () => void }) {
  const toast = useToast();
  const { t } = useLanguage();
  const center = useCenter();
  const [type, setType] = useState<"group" | "user" | "center">("group");
  const [ids, setIds] = useState<string[]>([]);
  const [students, setStudents] = useState<Member[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const switchType = (k: typeof type) => {
    setType(k);
    setIds([]);
    if (k === "user" && students === null) eduApi.members(centerId, { role: "student", limit: 100 }).then((p) => setStudents(p.items)).catch((e) => setError(errorText(e)));
  };
  const toggle = (id: string) => setIds((l) => (l.includes(id) ? l.filter((x) => x !== id) : [...l, id]));
  const options = type === "group" ? groups.filter((g) => g.status === "active").map((g) => ({ id: g.id, label: g.name })) : (students ?? []).map((s) => ({ id: s.user_id, label: s.name ?? t("edu.unnamed") }));

  const assign = async () => {
    setBusy(true);
    try {
      const r = await eduApi.assign(centerId, test.id, type, type === "center" ? [] : ids);
      toast.success(t("edu.td.assignedMsg", { created: r.created, notified: r.notified }));
      onDone();
      onClose();
    } catch (e) {
      setError(errorText(e));
      setBusy(false);
    }
  };

  return (
    <Modal title={t("edu.td.assignTitle")} onClose={onClose}>
      <ErrorBox message={error} />
      <div className="mb-4 flex flex-wrap gap-2" role="tablist">
        {([["group", t("edu.td.toGroup")], ["user", t("edu.td.toStudents")], ...(isManager(center.my_role) ? [["center", t("edu.td.toCenter")]] : [])] as [typeof type, string][]).map(([k, label]) => (
          <button key={k} type="button" role="tab" aria-selected={type === k} onClick={() => switchType(k)} className={`focusable rounded-xl px-3.5 py-2 text-sm font-semibold ${type === k ? "bg-primary text-on-primary" : "bg-card-hover text-muted"}`}>{label}</button>
        ))}
      </div>
      {type === "center" ? (
        <p className="rounded-xl bg-card-hover p-3 text-sm text-ink">{t("edu.td.wholeCenter")}</p>
      ) : options.length === 0 ? (
        <p className="py-4 text-center text-sm text-muted">{students === null && type === "user" ? t("edu.bell.loading") : t("edu.td.nothing")}</p>
      ) : (
        <ul className="max-h-64 divide-y divide-line overflow-y-auto rounded-xl border border-line">
          {options.map((o) => (
            <li key={o.id}><label className="flex cursor-pointer items-center gap-3 px-3.5 py-2.5 hover:bg-card-hover"><input type="checkbox" className="h-4 w-4 accent-[rgb(var(--primary))]" checked={ids.includes(o.id)} onChange={() => toggle(o.id)} /><span className="text-sm text-ink">{o.label}</span></label></li>
          ))}
        </ul>
      )}
      <div className="mt-5 flex justify-end gap-2">
        <button type="button" className="btn-ghost focusable" onClick={onClose}>{t("edu.cancel")}</button>
        <button type="button" className="btn-primary focusable" disabled={busy || (type !== "center" && ids.length === 0)} onClick={assign}>{busy ? t("edu.td.assigning") : t("edu.td.assign")}</button>
      </div>
    </Modal>
  );
}

export default function TestDetailPage() {
  const { t } = useLanguage();
  const { centerId, testId } = useParams<{ centerId: string; testId: string }>();
  const router = useRouter();
  const toast = useToast();
  const confirm = useConfirm();
  const test = useAsync(() => eduApi.test(centerId, testId), [centerId, testId]);
  const assignments = useAsync(() => eduApi.assignments(centerId, testId), [centerId, testId]);
  const groups = useAsync(() => eduApi.groups(centerId), [centerId]);
  const [editing, setEditing] = useState(false);
  const [assigning, setAssigning] = useState(false);
  const back = `/education/manage/${centerId}/tests`;
  const ct = test.data;

  const act = async (fn: () => Promise<unknown>, ok: string) => {
    try {
      await fn();
      toast.success(ok);
      test.reload();
    } catch (e) {
      toast.error(errorText(e));
    }
  };

  if (test.loading && !ct) return <RowsSkeleton rows={3} />;
  if (!ct) return <ErrorBox message={test.error ?? t("edu.td.notFound")} />;

  if (editing) {
    const initial: TestFormValue = { ...ct, questions: ct.questions.map((q) => ({ type: q.type, prompt: q.prompt, options: q.options, answer: q.answer, explanation_uz: q.explanation_uz })) };
    return (
      <div className="max-w-3xl">
        <PageHeader icon="PenLine" title={t("edu.td.editTitle")} />
        <TestForm initial={initial} submitLabel={t("edu.set.save")} lockStructure={false} onCancel={() => setEditing(false)} onSubmit={async (v) => { await eduApi.updateTest(centerId, testId, v); toast.success(t("edu.set.saved")); setEditing(false); test.reload(); }} />
      </div>
    );
  }

  return (
    <div className="max-w-3xl">
      <Link href={back} className="focusable mb-4 inline-flex items-center gap-1.5 rounded text-sm text-muted hover:text-primary"><ArrowLeft className="h-4 w-4" /> {t("edu.ts.title")}</Link>
      <PageHeader icon="ClipboardList" title={ct.title} description={t("edu.td.line", { q: ct.question_count, m: ct.duration_minutes, p: ct.passing_score })}
        actions={<div className="flex flex-wrap items-center gap-2"><StatusBadge status={ct.status} />
          {ct.status === "draft" && <button type="button" className="btn-ghost focusable" onClick={() => setEditing(true)}>{t("edu.td.edit")}</button>}
          {ct.status === "draft" && <button type="button" className="btn-primary focusable" onClick={() => act(() => eduApi.publishTest(centerId, testId), t("edu.td.published"))}>{t("edu.td.publish")}</button>}
          {ct.status === "published" && <button type="button" className="btn-primary focusable" onClick={() => setAssigning(true)}>{t("edu.td.assign")}</button>}
          {ct.status !== "archived" && <button type="button" className="btn-ghost focusable" onClick={async () => { if (await confirm({ title: t("edu.td.archiveTitle"), message: t("edu.td.archiveMsg"), confirmLabel: t("edu.td.archive"), danger: true })) { await act(() => eduApi.archiveTest(centerId, testId), t("edu.td.archived")); router.push(back); } }}>{t("edu.td.archive")}</button>}
        </div>} />
      <ErrorBox message={test.error} />

      <section className="card mb-6 grid gap-3 p-5 text-sm sm:grid-cols-2">
        <p><span className="text-muted">{t("edu.td.fSubject")}</span> <b className="text-ink">{ct.subject ?? "—"}</b></p>
        <p><span className="text-muted">{t("edu.td.fAttempts")}</span> <b className="text-ink">{ct.max_attempts}</b></p>
        <p><span className="text-muted">{t("edu.td.fStart")}</span> <b className="text-ink">{dateTime(ct.start_at)}</b></p>
        <p><span className="text-muted">{t("edu.td.fEnd")}</span> <b className="text-ink">{dateTime(ct.end_at)}</b></p>
      </section>

      <section className="mb-6">
        <h2 className="mb-3 text-lg font-bold text-ink">{t("edu.td.assigned")}</h2>
        {assignments.data && assignments.data.length > 0 ? (
          <div className="card divide-y divide-line">
            {assignments.data.map((a) => (
              <div key={a.id} className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
                <span className="text-ink">{a.target_type === "group" ? t("edu.td.tGroup") : a.target_type === "user" ? t("edu.td.tUser") : t("edu.td.tCenter")}: <b>{a.target_name ?? "—"}</b></span>
                <button type="button" className="focusable rounded text-red-500 hover:underline" onClick={async () => { await eduApi.unassign(centerId, testId, a.id).catch((e) => toast.error(errorText(e))); assignments.reload(); }}>{t("edu.td.unassign")}</button>
              </div>
            ))}
          </div>
        ) : <p className="rounded-xl bg-card-hover p-4 text-sm text-muted">{ct.status === "published" ? t("edu.td.notAssigned") : t("edu.td.publishFirst")}</p>}
      </section>

      <section>
        <h2 className="mb-3 text-lg font-bold text-ink">{t("edu.ex.questions")}</h2>
        <div className="space-y-3">
          {ct.questions.map((q, i) => (
            <div key={q.id} className="card p-4">
              <p className="whitespace-pre-line font-medium text-ink">{i + 1}. {q.prompt}</p>
              {q.type === "mcq" ? (
                <ul className="mt-2 space-y-1 text-sm">{Object.entries(q.options).map(([k, text]) => <li key={k} className={k === q.answer ? "font-semibold text-green-600" : "text-muted"}>{k}) {text}{k === q.answer ? " ✓" : ""}</li>)}</ul>
              ) : <p className="mt-2 text-sm text-green-600">{t("edu.td.answerLine", { a: q.answer })}</p>}
            </div>
          ))}
        </div>
      </section>
      {assigning && <AssignModal centerId={centerId} test={ct} groups={groups.data ?? []} onClose={() => setAssigning(false)} onDone={assignments.reload} />}
    </div>
  );
}
