"use client";

import { useState } from "react";
import { useParams } from "next/navigation";
import { UserPlus } from "lucide-react";
import { useConfirm, useToast } from "@/components/admin/AdminProviders";
import { InviteModal } from "@/components/education/InviteModal";
import { ErrorBox, ROLE_LABEL, RowsSkeleton } from "@/components/education/ui";
import { Avatar } from "@/components/ui/Avatar";
import { EmptyState } from "@/components/ui/EmptyState";
import { PageHeader } from "@/components/ui/PageHeader";
import { useAsync } from "@/lib/hooks/useAsync";
import { eduApi, errorText } from "@/lib/educationApi";

export default function TeachersPage() {
  const { centerId } = useParams<{ centerId: string }>();
  const toast = useToast();
  const confirm = useConfirm();
  const [invite, setInvite] = useState(false);
  const members = useAsync(() => eduApi.members(centerId, { limit: 100 }), [centerId]);
  const groups = useAsync(() => eduApi.groups(centerId), [centerId]);
  const staff = members.data?.items.filter((m) => m.role !== "student") ?? [];

  const remove = async (uid: string, name: string | null) => {
    if (!(await confirm({ title: "O'qituvchini chiqarasizmi?", message: `${name ?? "O'qituvchi"} guruhlardan ajratiladi.`, confirmLabel: "Chiqarish", danger: true }))) return;
    try {
      await eduApi.removeMember(centerId, uid);
      toast.success("O'qituvchi chiqarildi");
      members.reload();
      groups.reload();
    } catch (e) {
      toast.error(errorText(e));
    }
  };

  return (
    <div>
      <PageHeader icon="GraduationCap" title="O'qituvchilar" actions={<button type="button" className="btn-primary focusable" onClick={() => setInvite(true)}><UserPlus className="h-4 w-4" /> Taklif qilish</button>} />
      <ErrorBox message={members.error} />
      {members.loading && !members.data ? (
        <RowsSkeleton />
      ) : staff.length === 0 ? (
        <EmptyState icon="GraduationCap" title="O'qituvchilar yo'q" description="O'qituvchini taklif qiling, so'ng uni guruhga biriktiring." />
      ) : (
        <div className="card divide-y divide-line">
          {staff.map((m) => (
            <div key={m.user_id} className="flex items-center justify-between gap-3 px-4 py-3">
              <span className="flex items-center gap-3">
                <Avatar name={m.name} src={m.avatar_url} className="h-10 w-10 rounded-full" textClassName="text-sm" />
                <span><span className="block font-medium text-ink">{m.name ?? "Ismsiz"}</span><span className="block text-xs text-muted">{ROLE_LABEL[m.role]} · {m.email_masked}</span></span>
              </span>
              {m.role === "teacher" && <button type="button" className="focusable rounded text-sm text-red-500 hover:underline" onClick={() => remove(m.user_id, m.name)}>Chiqarish</button>}
            </div>
          ))}
        </div>
      )}
      {invite && <InviteModal centerId={centerId} role="teacher" groups={groups.data ?? []} onClose={() => setInvite(false)} onDone={() => members.reload()} />}
    </div>
  );
}
