"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { Plus, Users } from "lucide-react";
import { useConfirm, useToast } from "@/components/admin/AdminProviders";
import { useCenter } from "@/components/education/CenterContext";
import { ErrorBox, Field, Modal, RowsSkeleton, StatusBadge, inputCls } from "@/components/education/ui";
import { useLanguage } from "@/components/providers/LanguageProvider";
import { EmptyState } from "@/components/ui/EmptyState";
import { PageHeader } from "@/components/ui/PageHeader";
import { useAsync } from "@/lib/hooks/useAsync";
import { eduApi, errorText, isManager, type Group, type Member } from "@/lib/educationApi";

function GroupForm({ centerId, group, teachers, onClose, onSaved }: { centerId: string; group?: Group; teachers: Member[]; onClose: () => void; onSaved: () => void }) {
  const toast = useToast();
  const { t } = useLanguage();
  const [f, setF] = useState({ name: group?.name ?? "", description: group?.description ?? "", subject: group?.subject ?? "", teacher_id: group?.teacher_id ?? "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    const body = { name: f.name.trim(), description: f.description.trim(), subject: f.subject.trim() || null, teacher_id: f.teacher_id || null };
    try {
      if (group) await eduApi.updateGroup(centerId, group.id, body);
      else await eduApi.createGroup(centerId, body);
      toast.success(t("edu.gr.saved"));
      onSaved();
      onClose();
    } catch (err) {
      setError(errorText(err));
      setBusy(false);
    }
  };
  return (
    <Modal title={group ? t("edu.gr.edit") : t("edu.gr.new")} onClose={onClose}>
      <ErrorBox message={error} />
      <form onSubmit={save} className="space-y-4">
        <Field label={t("edu.tf.name")}><input required minLength={2} maxLength={120} className={inputCls} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder={t("edu.gr.namePh")} /></Field>
        <Field label={t("edu.tf.subject")}><input maxLength={64} className={inputCls} value={f.subject} onChange={(e) => setF({ ...f, subject: e.target.value })} placeholder={t("edu.gr.subjectPh")} /></Field>
        <Field label={t("edu.gr.teacher")}>
          <select className={inputCls} value={f.teacher_id} onChange={(e) => setF({ ...f, teacher_id: e.target.value })}>
            <option value="">{t("edu.gr.unassigned")}</option>
            {teachers.map((tc) => <option key={tc.user_id} value={tc.user_id}>{tc.name ?? t("edu.unnamed")}</option>)}
          </select>
        </Field>
        <Field label={t("edu.tf.desc")}><textarea rows={3} maxLength={1000} className={inputCls} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} /></Field>
        <div className="flex justify-end gap-2"><button type="button" className="btn-ghost focusable" onClick={onClose}>{t("edu.cancel")}</button><button className="btn-primary focusable" disabled={busy}>{busy ? t("edu.saving") : t("edu.set.save")}</button></div>
      </form>
    </Modal>
  );
}

function GroupStudents({ centerId, group, groups, onClose, onChanged }: { centerId: string; group: Group; groups: Group[]; onClose: () => void; onChanged: () => void }) {
  const toast = useToast();
  const { t } = useLanguage();
  const confirm = useConfirm();
  const students = useAsync(() => eduApi.groupStudents(centerId, group.id), [group.id]);
  const all = useAsync(() => eduApi.members(centerId, { role: "student", limit: 100 }), [centerId]);
  const [addId, setAddId] = useState("");
  const inGroup = new Set(students.data?.map((s) => s.user_id));
  const candidates = all.data?.items.filter((m) => !inGroup.has(m.user_id)) ?? [];
  const others = groups.filter((g) => g.id !== group.id && g.status === "active");

  const run = async (fn: () => Promise<unknown>, ok: string) => {
    try {
      await fn();
      toast.success(ok);
      students.reload();
      onChanged();
    } catch (e) {
      toast.error(errorText(e));
    }
  };

  return (
    <Modal title={t("edu.gr.studentsOf", { name: group.name })} onClose={onClose} wide>
      <div className="mb-4 flex gap-2">
        <select className={inputCls} value={addId} onChange={(e) => setAddId(e.target.value)} aria-label={t("edu.gr.addStudent")}>
          <option value="">{t("edu.gr.pickStudent")}</option>
          {candidates.map((m) => <option key={m.user_id} value={m.user_id}>{m.name ?? t("edu.unnamed")}</option>)}
        </select>
        <button type="button" className="btn-primary focusable shrink-0" disabled={!addId} onClick={() => run(async () => { await eduApi.addToGroup(centerId, group.id, [addId]); setAddId(""); }, t("edu.gr.added"))}>{t("edu.gr.add")}</button>
      </div>
      {students.loading && !students.data ? <RowsSkeleton rows={3} /> : students.data?.length === 0 ? (
        <p className="py-6 text-center text-sm text-muted">{t("edu.gr.emptyGroup")}</p>
      ) : (
        <ul className="divide-y divide-line rounded-xl border border-line">
          {students.data?.map((s) => (
            <li key={s.user_id} className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5">
              <span className="text-sm font-medium text-ink">{s.name ?? t("edu.unnamed")}</span>
              <span className="flex items-center gap-2">
                {others.length > 0 && (
                  <select aria-label={t("edu.gr.moveAria")} className="focusable rounded-lg border border-line bg-card px-2 py-1 text-xs text-ink" value="" onChange={(e) => e.target.value && run(() => eduApi.moveStudent(centerId, group.id, s.user_id, e.target.value), t("edu.gr.moved"))}>
                    <option value="">{t("edu.gr.move")}</option>
                    {others.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
                  </select>
                )}
                <button type="button" className="focusable rounded text-xs text-red-500 hover:underline" onClick={async () => { if (await confirm({ title: t("edu.gr.leaveTitle"), confirmLabel: t("edu.tc.remove"), danger: true })) run(() => eduApi.removeFromGroup(centerId, group.id, s.user_id), t("edu.gr.left")); }}>{t("edu.tc.remove")}</button>
              </span>
            </li>
          ))}
        </ul>
      )}
    </Modal>
  );
}

export default function GroupsPage() {
  const { centerId } = useParams<{ centerId: string }>();
  const center = useCenter();
  const { t } = useLanguage();
  const isOwner = isManager(center.my_role); // owner or center admin
  const groups = useAsync(() => eduApi.groups(centerId), [centerId]);
  const [teachers, setTeachers] = useState<Member[]>([]);
  const [form, setForm] = useState<{ group?: Group } | null>(null);
  const [manage, setManage] = useState<Group | null>(null);

  useEffect(() => {
    if (isOwner) eduApi.members(centerId, { limit: 100 }).then((p) => setTeachers(p.items.filter((m) => m.role !== "student"))).catch(() => undefined);
  }, [centerId, isOwner]);

  return (
    <div>
      <PageHeader icon="Library" title={t("edu.nav.groups")} actions={isOwner && <button type="button" className="btn-primary focusable" onClick={() => setForm({})}><Plus className="h-4 w-4" /> {t("edu.gr.new")}</button>} />
      <ErrorBox message={groups.error} />
      {groups.loading && !groups.data ? <RowsSkeleton /> : groups.data?.length === 0 ? (
        <EmptyState icon="Library" title={t("edu.gr.none")} description={isOwner ? t("edu.gr.noneOwner") : t("edu.gr.noneTeacher")} />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {groups.data?.map((g) => (
            <div key={g.id} className="card p-5">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0"><p className="truncate text-lg font-bold text-ink">{g.name}</p><p className="text-sm text-muted">{g.subject ?? t("edu.gr.noSubject")} · {g.teacher_name ?? t("edu.gr.noTeacher")}</p></div>
                <StatusBadge status={g.status} />
              </div>
              {g.description && <p className="mt-2 line-clamp-2 text-sm text-muted">{g.description}</p>}
              <div className="mt-4 flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 text-sm text-muted"><Users className="h-4 w-4" /> {t("edu.gr.count", { n: g.student_count })}</span>
                <span className="flex gap-2">
                  <button type="button" className="btn-ghost focusable" onClick={() => setManage(g)}>{t("edu.gr.students")}</button>
                  {isOwner && <button type="button" className="btn-ghost focusable" onClick={() => setForm({ group: g })}>{t("edu.gr.editBtn")}</button>}
                </span>
              </div>
            </div>
          ))}
        </div>
      )}
      {form && <GroupForm centerId={centerId} group={form.group} teachers={teachers} onClose={() => setForm(null)} onSaved={groups.reload} />}
      {manage && <GroupStudents centerId={centerId} group={manage} groups={groups.data ?? []} onClose={() => setManage(null)} onChanged={groups.reload} />}
    </div>
  );
}
