"use client";

import { useState } from "react";
import { useConfirm, useToast } from "@/components/admin/AdminProviders";
import { AdminPage } from "@/components/admin/AdminPage";
import { CenterLogo, ErrorBox, Field, Modal, RowsSkeleton, StatusBadge, inputCls } from "@/components/education/ui";
import { useLanguage } from "@/components/providers/LanguageProvider";
import { useAsync } from "@/lib/hooks/useAsync";
import { dateTime, eduApi, errorText, type AdminApplication } from "@/lib/educationApi";

export default function AdminEducationPage() {
  const toast = useToast();
  const { t } = useLanguage();
  const confirm = useConfirm();
  const [tab, setTab] = useState<"pending" | "centers">("pending");
  const [rejecting, setRejecting] = useState<AdminApplication | null>(null);
  const [note, setNote] = useState("");
  const apps = useAsync(() => eduApi.adminApplications("pending"), []);
  const centers = useAsync(() => eduApi.adminCenters(), []);

  const approve = async (a: AdminApplication) => {
    if (!(await confirm({ title: t("edu.ad.approveTitle"), message: t("edu.ad.approveMsg", { center: a.name, owner: a.applicant_name ?? t("edu.ad.applicant") }), confirmLabel: t("edu.ad.approve") }))) return;
    try {
      await eduApi.adminApprove(a.id);
      toast.success(t("edu.ad.activated"));
      apps.reload();
      centers.reload();
    } catch (e) {
      toast.error(errorText(e));
      apps.reload();
    }
  };
  const reject = async () => {
    if (!rejecting) return;
    try {
      await eduApi.adminReject(rejecting.id, note);
      toast.success(t("edu.ad.rejectedToast"));
      setRejecting(null);
      setNote("");
      apps.reload();
    } catch (e) {
      toast.error(errorText(e));
    }
  };
  const toggle = async (id: string, status: string) => {
    const block = status === "active";
    if (!(await confirm({ title: block ? t("edu.ad.blockTitle") : t("edu.ad.activateTitle"), message: block ? t("edu.ad.blockMsg") : undefined, confirmLabel: block ? t("edu.ad.block") : t("edu.ad.activate"), danger: block }))) return;
    try {
      await eduApi.adminUpdateCenter(id, { status: block ? "blocked" : "active" });
      centers.reload();
    } catch (e) {
      toast.error(errorText(e));
    }
  };

  return (
    <AdminPage icon="GraduationCap" title={t("edu.ad.title")} description={t("edu.ad.sub")}>
      <div className="mb-5 flex gap-2" role="tablist">
        {([["pending", `${t("edu.ad.tabApps")}${apps.data ? ` (${apps.data.length})` : ""}`], ["centers", t("edu.ad.tabCenters")]] as const).map(([k, label]) => (
          <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={`focusable rounded-xl px-4 py-2.5 text-base font-semibold ${tab === k ? "bg-primary text-on-primary" : "bg-card-hover text-muted"}`}>{label}</button>
        ))}
      </div>
      <ErrorBox message={apps.error ?? centers.error} />
      {tab === "pending" ? (
        apps.loading && !apps.data ? <RowsSkeleton /> : apps.data?.length === 0 ? <p className="rounded-xl bg-card-hover p-6 text-center text-muted">{t("edu.ad.noPending")}</p> : (
          <div className="space-y-4">
            {apps.data?.map((a) => (
              <div key={a.id} className="card p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex items-start gap-3"><CenterLogo src={a.logo_url} name={a.name} size={52} /><div><p className="text-lg font-bold text-ink">{a.name}</p><p className="text-sm text-muted">{a.applicant_name ?? t("edu.unnamed")} · {a.applicant_email ?? t("edu.ad.noEmail")} · {dateTime(a.created_at)}</p></div></div>
                  <div className="flex gap-2"><button type="button" className="btn-primary focusable" onClick={() => approve(a)}>{t("edu.ad.approve")}</button><button type="button" className="btn-ghost focusable" onClick={() => setRejecting(a)}>{t("edu.home.rejectBtn")}</button></div>
                </div>
                {a.description && <p className="mt-3 whitespace-pre-line text-sm text-ink">{a.description}</p>}
                <p className="mt-2 text-sm text-muted">{[a.contact_phone, a.contact_email, a.address].filter(Boolean).join(" · ") || t("edu.ad.noContact")}</p>
              </div>
            ))}
          </div>
        )
      ) : centers.loading && !centers.data ? <RowsSkeleton /> : (
        <div className="card divide-y divide-line">
          {centers.data?.length === 0 && <p className="p-6 text-center text-muted">{t("edu.ad.noCenters")}</p>}
          {centers.data?.map((c) => (
            <div key={c.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
              <span className="flex items-center gap-3"><CenterLogo src={c.logo_url} name={c.name} /><span><span className="block font-semibold text-ink">{c.name}</span><span className="block text-sm text-muted">{t("edu.ad.members", { n: c.member_count })} · {dateTime(c.created_at)}</span></span></span>
              <span className="flex items-center gap-3"><StatusBadge status={c.status} /><button type="button" className="btn-ghost focusable" onClick={() => toggle(c.id, c.status)}>{c.status === "active" ? t("edu.ad.block") : t("edu.ad.activate")}</button></span>
            </div>
          ))}
        </div>
      )}
      {rejecting && (
        <Modal title={t("edu.ad.rejectTitle")} onClose={() => setRejecting(null)}>
          <Field label={t("edu.ad.reasonLabel")}><textarea rows={3} maxLength={1000} className={inputCls} value={note} onChange={(e) => setNote(e.target.value)} /></Field>
          <div className="mt-4 flex justify-end gap-2"><button type="button" className="btn-ghost focusable" onClick={() => setRejecting(null)}>{t("edu.cancel")}</button><button type="button" className="btn-primary focusable" onClick={reject}>{t("edu.home.rejectBtn")}</button></div>
        </Modal>
      )}
    </AdminPage>
  );
}
