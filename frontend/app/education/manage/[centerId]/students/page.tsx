"use client";

import { useState } from "react";
import { useParams } from "next/navigation";
import { Copy, UserPlus } from "lucide-react";
import { useConfirm, useToast } from "@/components/admin/AdminProviders";
import { useCenter } from "@/components/education/CenterContext";
import { InviteModal } from "@/components/education/InviteModal";
import { ErrorBox, Modal, Pager, ROLE_KEY, RowsSkeleton, StatusBadge, inputCls } from "@/components/education/ui";
import { useLanguage } from "@/components/providers/LanguageProvider";
import { Avatar } from "@/components/ui/Avatar";
import { EmptyState } from "@/components/ui/EmptyState";
import { PageHeader } from "@/components/ui/PageHeader";
import { useAsync } from "@/lib/hooks/useAsync";
import { dateTime, eduApi, errorText, isManager } from "@/lib/educationApi";

const PAGE = 20;

export default function StudentsPage() {
  const { centerId } = useParams<{ centerId: string }>();
  const center = useCenter();
  const { t } = useLanguage();
  const toast = useToast();
  const confirm = useConfirm();
  const [q, setQ] = useState("");
  const [offset, setOffset] = useState(0);
  const [invite, setInvite] = useState(false);
  const [parentInvite, setParentInvite] = useState<{ id: string; name: string | null; url: string | null } | null>(null);
  const members = useAsync(() => eduApi.members(centerId, { role: "student", q: q || undefined, limit: PAGE, offset }), [centerId, q, offset]);
  const groups = useAsync(() => eduApi.groups(centerId), [centerId]);
  const invitations = useAsync(() => eduApi.centerInvitations(centerId, { status: "pending", limit: 10 }), [centerId]);
  const isOwner = isManager(center.my_role);

  const remove = async (uid: string, name: string | null) => {
    if (!(await confirm({ title: t("edu.st.removeTitle"), message: t("edu.st.removeMsg", { name: name ?? t("edu.st.student") }), confirmLabel: t("edu.tc.remove"), danger: true }))) return;
    try {
      await eduApi.removeMember(centerId, uid);
      toast.success(t("edu.st.removed"));
      members.reload();
    } catch (e) {
      toast.error(errorText(e));
    }
  };
  const makeParentLink = async (id: string, name: string | null) => {
    setParentInvite({ id, name, url: null });
    try {
      const r = await eduApi.centerGuardianInvite(centerId, id);
      setParentInvite({ id, name, url: `${window.location.origin}/parent/join/${r.token}` });
    } catch (e) {
      toast.error(errorText(e));
      setParentInvite(null);
    }
  };
  const cancel = async (id: string) => {
    try {
      await eduApi.cancelInvitation(centerId, id);
      toast.success(t("edu.st.cancelled"));
      invitations.reload();
    } catch (e) {
      toast.error(errorText(e));
    }
  };

  return (
    <div>
      <PageHeader
        icon="Target"
        title={t("edu.nav.students")}
        description={members.data ? t("edu.st.count", { n: members.data.total }) : undefined}
        actions={<button type="button" className="btn-primary focusable" onClick={() => setInvite(true)}><UserPlus className="h-4 w-4" /> {t("edu.tc.invite")}</button>}
      />
      <ErrorBox message={members.error} />
      <input className={`${inputCls} mb-4 max-w-sm`} placeholder={t("edu.st.searchPh")} value={q} onChange={(e) => { setOffset(0); setQ(e.target.value); }} aria-label={t("edu.qs.search")} />

      {members.loading && !members.data ? (
        <RowsSkeleton />
      ) : members.data && members.data.items.length === 0 ? (
        <EmptyState icon="Target" title={q ? t("edu.st.nobody") : t("edu.st.none")} description={q ? undefined : t("edu.st.noneHint")} />
      ) : (
        <div className="card overflow-x-auto">
          <table className="w-full min-w-[560px] text-left text-sm">
            <thead className="border-b border-line text-xs uppercase tracking-wide text-muted">
              <tr><th className="px-4 py-3">{t("edu.st.colStudent")}</th><th className="px-4 py-3">{t("edu.st.colGroups")}</th><th className="px-4 py-3">{t("edu.st.colJoined")}</th><th className="px-4 py-3" /></tr>
            </thead>
            <tbody className="divide-y divide-line">
              {members.data?.items.map((m) => (
                <tr key={m.user_id}>
                  <td className="px-4 py-3">
                    <span className="flex items-center gap-3">
                      <Avatar name={m.name} src={m.avatar_url} className="h-9 w-9 rounded-full" textClassName="text-xs" />
                      <span><span className="block font-medium text-ink">{m.name ?? t("edu.unnamed")}</span><span className="block text-xs text-muted">{m.email_masked}</span></span>
                    </span>
                  </td>
                  <td className="px-4 py-3 text-muted">{m.groups.join(", ") || "—"}</td>
                  <td className="px-4 py-3 text-muted">{dateTime(m.joined_at)}</td>
                  <td className="px-4 py-3 text-right"><span className="inline-flex items-center gap-3"><button type="button" className="focusable rounded text-sm text-primary hover:underline" onClick={() => makeParentLink(m.user_id, m.name)}>{t("edu.cp.invite")}</button>{isOwner && <button type="button" className="focusable rounded text-sm text-red-500 hover:underline" onClick={() => remove(m.user_id, m.name)}>{t("edu.tc.remove")}</button>}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {members.data && <Pager total={members.data.total} limit={PAGE} offset={offset} onChange={setOffset} />}

      {invitations.data && invitations.data.items.length > 0 && (
        <section className="mt-8">
          <h2 className="mb-3 text-lg font-bold text-ink">{t("edu.st.pending")}</h2>
          <div className="card divide-y divide-line">
            {invitations.data.items.map((i) => (
              <div key={i.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm">
                <span className="text-ink">
                  {i.kind === "link" ? t("edu.st.link") : i.invited_user_name ?? t("edu.st.user")} · {i.role === "student" ? t("edu.st.roleStudent") : t(ROLE_KEY[i.role]).toLowerCase()}{i.group_name ? ` · ${i.group_name}` : ""}
                  <span className="ml-2 text-xs text-muted">{t("edu.st.expiresShort", { date: dateTime(i.expires_at) })}</span>
                </span>
                <span className="flex items-center gap-3"><StatusBadge status={i.status} /><button type="button" className="focusable rounded text-sm text-red-500 hover:underline" onClick={() => cancel(i.id)}>{t("edu.cancel")}</button></span>
              </div>
            ))}
          </div>
        </section>
      )}
      {parentInvite && (
        <Modal title={t("edu.cp.inviteTitle", { name: parentInvite.name ?? t("edu.unnamed") })} onClose={() => setParentInvite(null)}>
          <p className="text-sm text-muted">{t("edu.cp.inviteHint")}</p>
          {parentInvite.url ? (
            <div className="mt-3 rounded-xl bg-card-hover p-3">
              <p className="break-all text-sm text-ink">{parentInvite.url}</p>
              <button type="button" className="btn-ghost focusable mt-2" onClick={async () => { await navigator.clipboard.writeText(parentInvite.url ?? ""); toast.success(t("edu.copied")); }}><Copy className="h-4 w-4" aria-hidden /> {t("edu.copy")}</button>
            </div>
          ) : <div className="skeleton mt-3 h-16 w-full" />}
        </Modal>
      )}
      {invite && <InviteModal centerId={centerId} role="student" groups={groups.data ?? []} onClose={() => setInvite(false)} onDone={() => { invitations.reload(); members.reload(); }} />}
    </div>
  );
}
