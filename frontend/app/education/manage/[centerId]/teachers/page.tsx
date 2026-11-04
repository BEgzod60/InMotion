"use client";

import { useState } from "react";
import { useParams } from "next/navigation";
import { UserPlus } from "lucide-react";
import { useConfirm, useToast } from "@/components/admin/AdminProviders";
import { InviteModal } from "@/components/education/InviteModal";
import { ErrorBox, ROLE_KEY, RowsSkeleton } from "@/components/education/ui";
import { useLanguage } from "@/components/providers/LanguageProvider";
import { Avatar } from "@/components/ui/Avatar";
import { EmptyState } from "@/components/ui/EmptyState";
import { PageHeader } from "@/components/ui/PageHeader";
import { useAsync } from "@/lib/hooks/useAsync";
import { useCenter } from "@/components/education/CenterContext";
import { eduApi, errorText } from "@/lib/educationApi";

export default function TeachersPage() {
  const { centerId } = useParams<{ centerId: string }>();
  const toast = useToast();
  const me = useCenter();
  const { t } = useLanguage();
  const confirm = useConfirm();
  const [invite, setInvite] = useState(false);
  const members = useAsync(() => eduApi.members(centerId, { limit: 100 }), [centerId]);
  const groups = useAsync(() => eduApi.groups(centerId), [centerId]);
  const staff = members.data?.items.filter((m) => m.role !== "student") ?? [];

  const remove = async (uid: string, name: string | null) => {
    if (!(await confirm({ title: t("edu.tc.removeTitle"), message: t("edu.tc.removeMsg", { name: name ?? t("edu.tc.teacher") }), confirmLabel: t("edu.tc.remove"), danger: true }))) return;
    try {
      await eduApi.removeMember(centerId, uid);
      toast.success(t("edu.tc.removed"));
      members.reload();
      groups.reload();
    } catch (e) {
      toast.error(errorText(e));
    }
  };

  return (
    <div>
      <PageHeader icon="GraduationCap" title={t("edu.tc.title")} actions={<button type="button" className="btn-primary focusable" onClick={() => setInvite(true)}><UserPlus className="h-4 w-4" /> {t("edu.tc.invite")}</button>} />
      <ErrorBox message={members.error} />
      {members.loading && !members.data ? (
        <RowsSkeleton />
      ) : staff.length === 0 ? (
        <EmptyState icon="GraduationCap" title={t("edu.tc.empty")} description={t("edu.tc.emptyHint")} />
      ) : (
        <div className="card divide-y divide-line">
          {staff.map((m) => (
            <div key={m.user_id} className="flex items-center justify-between gap-3 px-4 py-3">
              <span className="flex items-center gap-3">
                <Avatar name={m.name} src={m.avatar_url} className="h-10 w-10 rounded-full" textClassName="text-sm" />
                <span><span className="block font-medium text-ink">{m.name ?? t("edu.unnamed")}</span><span className="block text-xs text-muted">{t(ROLE_KEY[m.role])} · {m.email_masked}</span></span>
              </span>
              {m.role !== "owner" && (m.role !== "admin" || me.my_role === "owner") && <button type="button" className="focusable rounded text-sm text-red-500 hover:underline" onClick={() => remove(m.user_id, m.name)}>{t("edu.tc.remove")}</button>}
            </div>
          ))}
        </div>
      )}
      {invite && <InviteModal centerId={centerId} role="teacher" staffRoles={me.my_role === "owner" ? ["teacher", "group_manager", "admin"] : ["teacher", "group_manager"]} groups={groups.data ?? []} onClose={() => setInvite(false)} onDone={() => members.reload()} />}
    </div>
  );
}
