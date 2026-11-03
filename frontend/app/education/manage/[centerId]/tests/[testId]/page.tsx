"use client";

import { useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { useConfirm, useToast } from "@/components/admin/AdminProviders";
import { useCenter } from "@/components/education/CenterContext";
import { TestForm, type TestFormValue } from "@/components/education/TestForm";
import { ErrorBox, Modal, RowsSkeleton, StatusBadge } from "@/components/education/ui";
import { PageHeader } from "@/components/ui/PageHeader";
import { useAsync } from "@/lib/hooks/useAsync";
import { dateTime, eduApi, errorText, type CenterTest, type Group, type Member } from "@/lib/educationApi";

function AssignModal({ centerId, test, groups, onClose, onDone }: { centerId: string; test: CenterTest; groups: Group[]; onClose: () => void; onDone: () => void }) {
  const toast = useToast();
  const center = useCenter();
  const [type, setType] = useState<"group" | "user" | "center">("group");
  const [ids, setIds] = useState<string[]>([]);
  const [students, setStudents] = useState<Member[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const switchType = (t: typeof type) => {
    setType(t);
    setIds([]);
    if (t === "user" && students === null) eduApi.members(centerId, { role: "student", limit: 100 }).then((p) => setStudents(p.items)).catch((e) => setError(errorText(e)));
  };
  const toggle = (id: string) => setIds((l) => (l.includes(id) ? l.filter((x) => x !== id) : [...l, id]));
  const options = type === "group" ? groups.filter((g) => g.status === "active").map((g) => ({ id: g.id, label: g.name })) : (students ?? []).map((s) => ({ id: s.user_id, label: s.name ?? "Ismsiz" }));

  const assign = async () => {
    setBusy(true);
    try {
      const r = await eduApi.assign(centerId, test.id, type, type === "center" ? [] : ids);
      toast.success(`${r.created} ta tayinlash, ${r.notified} ta o'quvchiga xabar yuborildi`);
      onDone();
      onClose();
    } catch (e) {
      setError(errorText(e));
      setBusy(false);
    }
  };

  return (
    <Modal title="Testni tayinlash" onClose={onClose}>
      <ErrorBox message={error} />
      <div className="mb-4 flex flex-wrap gap-2" role="tablist">
        {([["group", "Guruhga"], ["user", "O'quvchilarga"], ...(center.my_role === "owner" ? [["center", "Butun markazga"]] : [])] as [typeof type, string][]).map(([t, label]) => (
          <button key={t} type="button" role="tab" aria-selected={type === t} onClick={() => switchType(t)} className={`focusable rounded-xl px-3.5 py-2 text-sm font-semibold ${type === t ? "bg-primary text-on-primary" : "bg-card-hover text-muted"}`}>{label}</button>
        ))}
      </div>
      {type === "center" ? (
        <p className="rounded-xl bg-card-hover p-3 text-sm text-ink">Test markazning barcha o&apos;quvchilariga tayinlanadi.</p>
      ) : options.length === 0 ? (
        <p className="py-4 text-center text-sm text-muted">{students === null && type === "user" ? "Yuklanmoqda…" : "Tanlash uchun hech narsa yo'q"}</p>
      ) : (
        <ul className="max-h-64 divide-y divide-line overflow-y-auto rounded-xl border border-line">
          {options.map((o) => (
            <li key={o.id}><label className="flex cursor-pointer items-center gap-3 px-3.5 py-2.5 hover:bg-card-hover"><input type="checkbox" className="h-4 w-4 accent-[rgb(var(--primary))]" checked={ids.includes(o.id)} onChange={() => toggle(o.id)} /><span className="text-sm text-ink">{o.label}</span></label></li>
          ))}
        </ul>
      )}
      <div className="mt-5 flex justify-end gap-2">
        <button type="button" className="btn-ghost focusable" onClick={onClose}>Bekor qilish</button>
        <button type="button" className="btn-primary focusable" disabled={busy || (type !== "center" && ids.length === 0)} onClick={assign}>{busy ? "Tayinlanmoqda…" : "Tayinlash"}</button>
      </div>
    </Modal>
  );
}

export default function TestDetailPage() {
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
  const t = test.data;

  const act = async (fn: () => Promise<unknown>, ok: string) => {
    try {
      await fn();
      toast.success(ok);
      test.reload();
    } catch (e) {
      toast.error(errorText(e));
    }
  };

  if (test.loading && !t) return <RowsSkeleton rows={3} />;
  if (!t) return <ErrorBox message={test.error ?? "Test topilmadi"} />;

  if (editing) {
    const initial: TestFormValue = { ...t, questions: t.questions.map((q) => ({ type: q.type, prompt: q.prompt, options: q.options, answer: q.answer, explanation_uz: q.explanation_uz })) };
    return (
      <div className="max-w-3xl">
        <PageHeader icon="PenLine" title="Testni tahrirlash" />
        <TestForm initial={initial} submitLabel="Saqlash" lockStructure={false} onCancel={() => setEditing(false)} onSubmit={async (v) => { await eduApi.updateTest(centerId, testId, v); toast.success("Saqlandi"); setEditing(false); test.reload(); }} />
      </div>
    );
  }

  return (
    <div className="max-w-3xl">
      <Link href={back} className="focusable mb-4 inline-flex items-center gap-1.5 rounded text-sm text-muted hover:text-primary"><ArrowLeft className="h-4 w-4" /> Testlar</Link>
      <PageHeader icon="ClipboardList" title={t.title} description={`${t.question_count} ta savol · ${t.duration_minutes} daqiqa · o'tish bali ${t.passing_score}%`}
        actions={<div className="flex flex-wrap items-center gap-2"><StatusBadge status={t.status} />
          {t.status === "draft" && <button type="button" className="btn-ghost focusable" onClick={() => setEditing(true)}>Tahrirlash</button>}
          {t.status === "draft" && <button type="button" className="btn-primary focusable" onClick={() => act(() => eduApi.publishTest(centerId, testId), "Test e'lon qilindi")}>E&apos;lon qilish</button>}
          {t.status === "published" && <button type="button" className="btn-primary focusable" onClick={() => setAssigning(true)}>Tayinlash</button>}
          {t.status !== "archived" && <button type="button" className="btn-ghost focusable" onClick={async () => { if (await confirm({ title: "Testni arxivlaysizmi?", message: "Yangi urinishlar boshlanmaydi; natijalar saqlanadi.", confirmLabel: "Arxivlash", danger: true })) { await act(() => eduApi.archiveTest(centerId, testId), "Arxivlandi"); router.push(back); } }}>Arxivlash</button>}
        </div>} />
      <ErrorBox message={test.error} />

      <section className="card mb-6 grid gap-3 p-5 text-sm sm:grid-cols-2">
        <p><span className="text-muted">Fan:</span> <b className="text-ink">{t.subject ?? "—"}</b></p>
        <p><span className="text-muted">Urinishlar:</span> <b className="text-ink">{t.max_attempts}</b></p>
        <p><span className="text-muted">Boshlanish:</span> <b className="text-ink">{dateTime(t.start_at)}</b></p>
        <p><span className="text-muted">Tugash:</span> <b className="text-ink">{dateTime(t.end_at)}</b></p>
      </section>

      <section className="mb-6">
        <h2 className="mb-3 text-lg font-bold text-ink">Tayinlanganlar</h2>
        {assignments.data && assignments.data.length > 0 ? (
          <div className="card divide-y divide-line">
            {assignments.data.map((a) => (
              <div key={a.id} className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
                <span className="text-ink">{a.target_type === "group" ? "Guruh" : a.target_type === "user" ? "O'quvchi" : "Markaz"}: <b>{a.target_name ?? "—"}</b></span>
                <button type="button" className="focusable rounded text-red-500 hover:underline" onClick={async () => { await eduApi.unassign(centerId, testId, a.id).catch((e) => toast.error(errorText(e))); assignments.reload(); }}>Olib tashlash</button>
              </div>
            ))}
          </div>
        ) : <p className="rounded-xl bg-card-hover p-4 text-sm text-muted">{t.status === "published" ? "Hali hech kimga tayinlanmagan." : "Tayinlash uchun avval testni e'lon qiling."}</p>}
      </section>

      <section>
        <h2 className="mb-3 text-lg font-bold text-ink">Savollar</h2>
        <div className="space-y-3">
          {t.questions.map((q, i) => (
            <div key={q.id} className="card p-4">
              <p className="whitespace-pre-line font-medium text-ink">{i + 1}. {q.prompt}</p>
              {q.type === "mcq" ? (
                <ul className="mt-2 space-y-1 text-sm">{Object.entries(q.options).map(([k, text]) => <li key={k} className={k === q.answer ? "font-semibold text-green-600" : "text-muted"}>{k}) {text}{k === q.answer ? " ✓" : ""}</li>)}</ul>
              ) : <p className="mt-2 text-sm text-green-600">Javob: {q.answer}</p>}
            </div>
          ))}
        </div>
      </section>
      {assigning && <AssignModal centerId={centerId} test={t} groups={groups.data ?? []} onClose={() => setAssigning(false)} onDone={assignments.reload} />}
    </div>
  );
}
