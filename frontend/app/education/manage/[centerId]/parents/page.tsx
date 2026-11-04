"use client";

import { useParams } from "next/navigation";
import { useConfirm, useToast } from "@/components/admin/AdminProviders";
import { LinkBadge, relationLabel } from "@/components/education/guardian";
import { ErrorBox, RowsSkeleton, timeAgo } from "@/components/education/ui";
import { useLanguage } from "@/components/providers/LanguageProvider";
import { EmptyState } from "@/components/ui/EmptyState";
import { PageHeader } from "@/components/ui/PageHeader";
import { useAsync } from "@/lib/hooks/useAsync";
import { eduApi, errorText } from "@/lib/educationApi";

/** Requests from parents who came through this center's link. Confirm only people you know are family. */
export default function CenterParentsPage() {
  const { t } = useLanguage();
  const { centerId } = useParams<{ centerId: string }>();
  const toast = useToast();
  const confirm = useConfirm();
  const list = useAsync(() => eduApi.centerGuardianLinks(centerId), [centerId]);

  const act = async (id: string, kind: "confirm" | "reject" | "revoke", guardian: string | null, student: string | null) => {
    if (kind === "confirm" && !(await confirm({
      title: t("edu.cp.confirmTitle"),
      message: t("edu.cp.confirmMsg", { guardian: guardian ?? t("edu.st.user"), student: student ?? t("edu.st.student") }),
      confirmLabel: t("edu.cp.confirm"),
    }))) return;
    try {
      await eduApi.centerGuardianAct(centerId, id, kind);
      toast.success(t("edu.cp.done"));
      list.reload();
    } catch (e) {
      toast.error(errorText(e));
    }
  };

  return (
    <div>
      <PageHeader icon="Users" title={t("edu.cp.title")} description={t("edu.cp.sub")} />
      <ErrorBox message={list.error} />
      {list.loading && !list.data ? <RowsSkeleton /> : list.data && list.data.length === 0 ? (
        <EmptyState icon="Users" title={t("edu.cp.none")} description={t("edu.cp.noneHint")} />
      ) : (
        <div className="card overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead className="border-b border-line text-xs uppercase tracking-wide text-muted">
              <tr><th className="px-4 py-3">{t("edu.cp.student")}</th><th className="px-4 py-3">{t("edu.cp.guardian")}</th><th className="px-4 py-3">{t("edu.cp.relation")}</th><th className="px-4 py-3">{t("edu.cp.status")}</th><th className="px-4 py-3" /></tr>
            </thead>
            <tbody className="divide-y divide-line">
              {list.data?.map((l) => (
                <tr key={l.link_id}>
                  <td className="px-4 py-3 font-medium text-ink">{l.student_name ?? t("edu.unnamed")}</td>
                  <td className="px-4 py-3 text-ink">{l.guardian_name ?? t("edu.unnamed")}<span className="block text-xs text-muted">{l.guardian_email_masked} · {timeAgo(l.created_at, t)}</span></td>
                  <td className="px-4 py-3 text-muted">{relationLabel(t, l.relationship)}</td>
                  <td className="px-4 py-3"><LinkBadge status={l.status} /></td>
                  <td className="px-4 py-3 text-right">
                    <span className="inline-flex items-center gap-3">
                      {l.status === "verification_required" && <>
                        <button type="button" className="btn-primary focusable" onClick={() => act(l.link_id, "confirm", l.guardian_name, l.student_name)}>{t("edu.cp.confirm")}</button>
                        <button type="button" className="btn-ghost focusable" onClick={() => act(l.link_id, "reject", l.guardian_name, l.student_name)}>{t("edu.cp.reject")}</button>
                      </>}
                      {l.status === "active" && <button type="button" className="focusable rounded text-sm text-red-500 hover:underline" onClick={() => act(l.link_id, "revoke", l.guardian_name, l.student_name)}>{t("edu.cp.revoke")}</button>}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
