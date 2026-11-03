"use client";

import { useState } from "react";
import { useConfirm, useToast } from "@/components/admin/AdminProviders";
import { AdminPage } from "@/components/admin/AdminPage";
import { CenterLogo, ErrorBox, Field, Modal, RowsSkeleton, StatusBadge, inputCls } from "@/components/education/ui";
import { useAsync } from "@/lib/hooks/useAsync";
import { dateTime, eduApi, errorText, type AdminApplication } from "@/lib/educationApi";

export default function AdminEducationPage() {
  const toast = useToast();
  const confirm = useConfirm();
  const [tab, setTab] = useState<"pending" | "centers">("pending");
  const [rejecting, setRejecting] = useState<AdminApplication | null>(null);
  const [note, setNote] = useState("");
  const apps = useAsync(() => eduApi.adminApplications("pending"), []);
  const centers = useAsync(() => eduApi.adminCenters(), []);

  const approve = async (a: AdminApplication) => {
    if (!(await confirm({ title: "Arizani tasdiqlaysizmi?", message: `${a.name} markazi ochiladi, ${a.applicant_name ?? "ariza egasi"} markaz egasi bo'ladi.`, confirmLabel: "Tasdiqlash" }))) return;
    try {
      await eduApi.adminApprove(a.id);
      toast.success("Markaz faollashtirildi");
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
      toast.success("Ariza rad etildi");
      setRejecting(null);
      setNote("");
      apps.reload();
    } catch (e) {
      toast.error(errorText(e));
    }
  };
  const toggle = async (id: string, status: string) => {
    const block = status === "active";
    if (!(await confirm({ title: block ? "Markazni bloklaysizmi?" : "Markazni faollashtirasizmi?", message: block ? "A'zolar markaz ma'lumotlariga kira olmaydi. Hech narsa o'chirilmaydi." : undefined, confirmLabel: block ? "Bloklash" : "Faollashtirish", danger: block }))) return;
    try {
      await eduApi.adminUpdateCenter(id, { status: block ? "blocked" : "active" });
      centers.reload();
    } catch (e) {
      toast.error(errorText(e));
    }
  };

  return (
    <AdminPage icon="GraduationCap" title="O'quv markazlari" description="Arizalarni ko'rib chiqish va markazlarni boshqarish">
      <div className="mb-5 flex gap-2" role="tablist">
        {([["pending", `Arizalar${apps.data ? ` (${apps.data.length})` : ""}`], ["centers", "Markazlar"]] as const).map(([k, label]) => (
          <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={`focusable rounded-xl px-4 py-2.5 text-base font-semibold ${tab === k ? "bg-primary text-on-primary" : "bg-card-hover text-muted"}`}>{label}</button>
        ))}
      </div>
      <ErrorBox message={apps.error ?? centers.error} />
      {tab === "pending" ? (
        apps.loading && !apps.data ? <RowsSkeleton /> : apps.data?.length === 0 ? <p className="rounded-xl bg-card-hover p-6 text-center text-muted">Kutilayotgan ariza yo&apos;q</p> : (
          <div className="space-y-4">
            {apps.data?.map((a) => (
              <div key={a.id} className="card p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex items-start gap-3"><CenterLogo src={a.logo_url} name={a.name} size={52} /><div><p className="text-lg font-bold text-ink">{a.name}</p><p className="text-sm text-muted">{a.applicant_name ?? "Ismsiz"} · {a.applicant_email ?? "email yo'q"} · {dateTime(a.created_at)}</p></div></div>
                  <div className="flex gap-2"><button type="button" className="btn-primary focusable" onClick={() => approve(a)}>Tasdiqlash</button><button type="button" className="btn-ghost focusable" onClick={() => setRejecting(a)}>Rad etish</button></div>
                </div>
                {a.description && <p className="mt-3 whitespace-pre-line text-sm text-ink">{a.description}</p>}
                <p className="mt-2 text-sm text-muted">{[a.contact_phone, a.contact_email, a.address].filter(Boolean).join(" · ") || "Aloqa ma'lumoti yo'q"}</p>
              </div>
            ))}
          </div>
        )
      ) : centers.loading && !centers.data ? <RowsSkeleton /> : (
        <div className="card divide-y divide-line">
          {centers.data?.length === 0 && <p className="p-6 text-center text-muted">Markazlar yo&apos;q</p>}
          {centers.data?.map((c) => (
            <div key={c.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
              <span className="flex items-center gap-3"><CenterLogo src={c.logo_url} name={c.name} /><span><span className="block font-semibold text-ink">{c.name}</span><span className="block text-sm text-muted">{c.member_count} ta a&apos;zo · {dateTime(c.created_at)}</span></span></span>
              <span className="flex items-center gap-3"><StatusBadge status={c.status} /><button type="button" className="btn-ghost focusable" onClick={() => toggle(c.id, c.status)}>{c.status === "active" ? "Bloklash" : "Faollashtirish"}</button></span>
            </div>
          ))}
        </div>
      )}
      {rejecting && (
        <Modal title="Arizani rad etish" onClose={() => setRejecting(null)}>
          <Field label="Sabab (ariza egasiga ko'rsatiladi)"><textarea rows={3} maxLength={1000} className={inputCls} value={note} onChange={(e) => setNote(e.target.value)} /></Field>
          <div className="mt-4 flex justify-end gap-2"><button type="button" className="btn-ghost focusable" onClick={() => setRejecting(null)}>Bekor qilish</button><button type="button" className="btn-primary focusable" onClick={reject}>Rad etish</button></div>
        </Modal>
      )}
    </AdminPage>
  );
}
