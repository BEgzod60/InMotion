"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { Plus, Users } from "lucide-react";
import { useConfirm, useToast } from "@/components/admin/AdminProviders";
import { useCenter } from "@/components/education/CenterContext";
import { ErrorBox, Field, Modal, RowsSkeleton, StatusBadge, inputCls } from "@/components/education/ui";
import { EmptyState } from "@/components/ui/EmptyState";
import { PageHeader } from "@/components/ui/PageHeader";
import { useAsync } from "@/lib/hooks/useAsync";
import { eduApi, errorText, type Group, type Member } from "@/lib/educationApi";

function GroupForm({ centerId, group, teachers, onClose, onSaved }: { centerId: string; group?: Group; teachers: Member[]; onClose: () => void; onSaved: () => void }) {
  const toast = useToast();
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
      toast.success("Saqlandi");
      onSaved();
      onClose();
    } catch (err) {
      setError(errorText(err));
      setBusy(false);
    }
  };
  return (
    <Modal title={group ? "Guruhni tahrirlash" : "Yangi guruh"} onClose={onClose}>
      <ErrorBox message={error} />
      <form onSubmit={save} className="space-y-4">
        <Field label="Nomi"><input required minLength={2} maxLength={120} className={inputCls} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="SAT Foundation A1" /></Field>
        <Field label="Fan"><input maxLength={64} className={inputCls} value={f.subject} onChange={(e) => setF({ ...f, subject: e.target.value })} placeholder="Matematika, IELTS, CEFR…" /></Field>
        <Field label="O'qituvchi">
          <select className={inputCls} value={f.teacher_id} onChange={(e) => setF({ ...f, teacher_id: e.target.value })}>
            <option value="">Biriktirilmagan</option>
            {teachers.map((t) => <option key={t.user_id} value={t.user_id}>{t.name ?? "Ismsiz"}</option>)}
          </select>
        </Field>
        <Field label="Tavsif"><textarea rows={3} maxLength={1000} className={inputCls} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} /></Field>
        <div className="flex justify-end gap-2"><button type="button" className="btn-ghost focusable" onClick={onClose}>Bekor qilish</button><button className="btn-primary focusable" disabled={busy}>{busy ? "Saqlanmoqda…" : "Saqlash"}</button></div>
      </form>
    </Modal>
  );
}

function GroupStudents({ centerId, group, groups, onClose, onChanged }: { centerId: string; group: Group; groups: Group[]; onClose: () => void; onChanged: () => void }) {
  const toast = useToast();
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
    <Modal title={`${group.name}: o'quvchilar`} onClose={onClose} wide>
      <div className="mb-4 flex gap-2">
        <select className={inputCls} value={addId} onChange={(e) => setAddId(e.target.value)} aria-label="O'quvchi qo'shish">
          <option value="">O&apos;quvchi tanlang…</option>
          {candidates.map((m) => <option key={m.user_id} value={m.user_id}>{m.name ?? "Ismsiz"}</option>)}
        </select>
        <button type="button" className="btn-primary focusable shrink-0" disabled={!addId} onClick={() => run(async () => { await eduApi.addToGroup(centerId, group.id, [addId]); setAddId(""); }, "Qo'shildi")}>Qo&apos;shish</button>
      </div>
      {students.loading && !students.data ? <RowsSkeleton rows={3} /> : students.data?.length === 0 ? (
        <p className="py-6 text-center text-sm text-muted">Guruhda hali o&apos;quvchi yo&apos;q</p>
      ) : (
        <ul className="divide-y divide-line rounded-xl border border-line">
          {students.data?.map((s) => (
            <li key={s.user_id} className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5">
              <span className="text-sm font-medium text-ink">{s.name ?? "Ismsiz"}</span>
              <span className="flex items-center gap-2">
                {others.length > 0 && (
                  <select aria-label="Boshqa guruhga o'tkazish" className="focusable rounded-lg border border-line bg-card px-2 py-1 text-xs text-ink" value="" onChange={(e) => e.target.value && run(() => eduApi.moveStudent(centerId, group.id, s.user_id, e.target.value), "O'tkazildi")}>
                    <option value="">O&apos;tkazish…</option>
                    {others.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
                  </select>
                )}
                <button type="button" className="focusable rounded text-xs text-red-500 hover:underline" onClick={async () => { if (await confirm({ title: "Guruhdan chiqarasizmi?", confirmLabel: "Chiqarish", danger: true })) run(() => eduApi.removeFromGroup(centerId, group.id, s.user_id), "Chiqarildi"); }}>Chiqarish</button>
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
  const isOwner = center.my_role === "owner";
  const groups = useAsync(() => eduApi.groups(centerId), [centerId]);
  const [teachers, setTeachers] = useState<Member[]>([]);
  const [form, setForm] = useState<{ group?: Group } | null>(null);
  const [manage, setManage] = useState<Group | null>(null);

  useEffect(() => {
    if (isOwner) eduApi.members(centerId, { limit: 100 }).then((p) => setTeachers(p.items.filter((m) => m.role !== "student"))).catch(() => undefined);
  }, [centerId, isOwner]);

  return (
    <div>
      <PageHeader icon="Library" title="Guruhlar" actions={isOwner && <button type="button" className="btn-primary focusable" onClick={() => setForm({})}><Plus className="h-4 w-4" /> Yangi guruh</button>} />
      <ErrorBox message={groups.error} />
      {groups.loading && !groups.data ? <RowsSkeleton /> : groups.data?.length === 0 ? (
        <EmptyState icon="Library" title="Guruhlar yo'q" description={isOwner ? "Birinchi guruhingizni yarating: masalan, “SAT Foundation A1”." : "Sizga hali guruh biriktirilmagan."} />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {groups.data?.map((g) => (
            <div key={g.id} className="card p-5">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0"><p className="truncate text-lg font-bold text-ink">{g.name}</p><p className="text-sm text-muted">{g.subject ?? "Fan ko'rsatilmagan"} · {g.teacher_name ?? "O'qituvchi yo'q"}</p></div>
                <StatusBadge status={g.status} />
              </div>
              {g.description && <p className="mt-2 line-clamp-2 text-sm text-muted">{g.description}</p>}
              <div className="mt-4 flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 text-sm text-muted"><Users className="h-4 w-4" /> {g.student_count} ta o&apos;quvchi</span>
                <span className="flex gap-2">
                  <button type="button" className="btn-ghost focusable" onClick={() => setManage(g)}>O&apos;quvchilar</button>
                  {isOwner && <button type="button" className="btn-ghost focusable" onClick={() => setForm({ group: g })}>Tahrirlash</button>}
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
