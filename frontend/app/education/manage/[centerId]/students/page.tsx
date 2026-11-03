"use client";

import { useState } from "react";
import { useParams } from "next/navigation";
import { UserPlus } from "lucide-react";
import { useConfirm, useToast } from "@/components/admin/AdminProviders";
import { useCenter } from "@/components/education/CenterContext";
import { InviteModal } from "@/components/education/InviteModal";
import { ErrorBox, Pager, RowsSkeleton, StatusBadge, inputCls } from "@/components/education/ui";
import { Avatar } from "@/components/ui/Avatar";
import { EmptyState } from "@/components/ui/EmptyState";
import { PageHeader } from "@/components/ui/PageHeader";
import { useAsync } from "@/lib/hooks/useAsync";
import { dateTime, eduApi, errorText } from "@/lib/educationApi";

const PAGE = 20;

export default function StudentsPage() {
  const { centerId } = useParams<{ centerId: string }>();
  const center = useCenter();
  const toast = useToast();
  const confirm = useConfirm();
  const [q, setQ] = useState("");
  const [offset, setOffset] = useState(0);
  const [invite, setInvite] = useState(false);
  const members = useAsync(() => eduApi.members(centerId, { role: "student", q: q || undefined, limit: PAGE, offset }), [centerId, q, offset]);
  const groups = useAsync(() => eduApi.groups(centerId), [centerId]);
  const invitations = useAsync(() => eduApi.centerInvitations(centerId, { status: "pending", limit: 10 }), [centerId]);
  const isOwner = center.my_role === "owner";

  const remove = async (uid: string, name: string | null) => {
    if (!(await confirm({ title: "O'quvchini markazdan chiqarasizmi?", message: `${name ?? "O'quvchi"} guruhlardan ham chiqariladi. Natijalari saqlanadi.`, confirmLabel: "Chiqarish", danger: true }))) return;
    try {
      await eduApi.removeMember(centerId, uid);
      toast.success("O'quvchi chiqarildi");
      members.reload();
    } catch (e) {
      toast.error(errorText(e));
    }
  };
  const cancel = async (id: string) => {
    try {
      await eduApi.cancelInvitation(centerId, id);
      toast.success("Taklif bekor qilindi");
      invitations.reload();
    } catch (e) {
      toast.error(errorText(e));
    }
  };

  return (
    <div>
      <PageHeader
        icon="Target"
        title="O'quvchilar"
        description={members.data ? `${members.data.total} ta o'quvchi` : undefined}
        actions={<button type="button" className="btn-primary focusable" onClick={() => setInvite(true)}><UserPlus className="h-4 w-4" /> Taklif qilish</button>}
      />
      <ErrorBox message={members.error} />
      <input className={`${inputCls} mb-4 max-w-sm`} placeholder="Ism yoki email bo'yicha qidirish" value={q} onChange={(e) => { setOffset(0); setQ(e.target.value); }} aria-label="Qidirish" />

      {members.loading && !members.data ? (
        <RowsSkeleton />
      ) : members.data && members.data.items.length === 0 ? (
        <EmptyState icon="Target" title={q ? "Hech kim topilmadi" : "Hozircha o'quvchi yo'q"} description={q ? undefined : "O'quvchilarni qidirib yoki havola orqali taklif qiling."} />
      ) : (
        <div className="card overflow-x-auto">
          <table className="w-full min-w-[560px] text-left text-sm">
            <thead className="border-b border-line text-xs uppercase tracking-wide text-muted">
              <tr><th className="px-4 py-3">O&apos;quvchi</th><th className="px-4 py-3">Guruhlar</th><th className="px-4 py-3">Qo&apos;shilgan</th>{isOwner && <th className="px-4 py-3" />}</tr>
            </thead>
            <tbody className="divide-y divide-line">
              {members.data?.items.map((m) => (
                <tr key={m.user_id}>
                  <td className="px-4 py-3">
                    <span className="flex items-center gap-3">
                      <Avatar name={m.name} src={m.avatar_url} className="h-9 w-9 rounded-full" textClassName="text-xs" />
                      <span><span className="block font-medium text-ink">{m.name ?? "Ismsiz"}</span><span className="block text-xs text-muted">{m.email_masked}</span></span>
                    </span>
                  </td>
                  <td className="px-4 py-3 text-muted">{m.groups.join(", ") || "—"}</td>
                  <td className="px-4 py-3 text-muted">{dateTime(m.joined_at)}</td>
                  {isOwner && <td className="px-4 py-3 text-right"><button type="button" className="focusable rounded text-sm text-red-500 hover:underline" onClick={() => remove(m.user_id, m.name)}>Chiqarish</button></td>}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {members.data && <Pager total={members.data.total} limit={PAGE} offset={offset} onChange={setOffset} />}

      {invitations.data && invitations.data.items.length > 0 && (
        <section className="mt-8">
          <h2 className="mb-3 text-lg font-bold text-ink">Kutilayotgan takliflar</h2>
          <div className="card divide-y divide-line">
            {invitations.data.items.map((i) => (
              <div key={i.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm">
                <span className="text-ink">
                  {i.kind === "link" ? "Havola" : i.invited_user_name ?? "Foydalanuvchi"} · {i.role === "teacher" ? "o'qituvchi" : "o'quvchi"}{i.group_name ? ` · ${i.group_name}` : ""}
                  <span className="ml-2 text-xs text-muted">muddati: {dateTime(i.expires_at)}</span>
                </span>
                <span className="flex items-center gap-3"><StatusBadge status={i.status} /><button type="button" className="focusable rounded text-sm text-red-500 hover:underline" onClick={() => cancel(i.id)}>Bekor qilish</button></span>
              </div>
            ))}
          </div>
        </section>
      )}
      {invite && <InviteModal centerId={centerId} role="student" groups={groups.data ?? []} onClose={() => setInvite(false)} onDone={() => { invitations.reload(); members.reload(); }} />}
    </div>
  );
}
