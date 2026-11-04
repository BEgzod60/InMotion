"use client";

import { useState } from "react";
import { useConfirm, useToast } from "@/components/admin/AdminProviders";
import { AdminPage } from "@/components/admin/AdminPage";
import { CenterLogo, ErrorBox, Field, Modal, RowsSkeleton, StatusBadge, inputCls } from "@/components/education/ui";
import { useLanguage } from "@/components/providers/LanguageProvider";
import { useAsync } from "@/lib/hooks/useAsync";
import { dateTime, eduApi, errorText, type AdminApplication, type AdminCenter, type PlanInfo } from "@/lib/educationApi";
import { FEATURE_LIST, FEATURE_KEY } from "@/components/education/features";

const STATUSES = ["trial", "active", "past_due", "expired"] as const;
const toLocalDate = (iso: string | null) => (iso ? new Date(iso).toISOString().slice(0, 10) : "");

/** Super Admin: set a center's plan, status, period end and grace days. Nothing is charged here. */
function SubscriptionModal({ center, plans, onClose, onDone }: { center: AdminCenter; plans: PlanInfo[]; onClose: () => void; onDone: () => void }) {
  const { t } = useLanguage();
  const toast = useToast();
  const current = useAsync(() => eduApi.adminSubscription(center.id), [center.id]);
  const [f, setF] = useState<{ plan: string; status: string; end: string; grace: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const form = f ?? {
    plan: current.data?.plan_slug ?? plans.find((p) => p.is_active)?.slug ?? "",
    status: current.data?.status ?? "active",
    end: toLocalDate(current.data?.current_period_end ?? null),
    grace: 0,
  };
  const set = (patch: Partial<typeof form>) => setF({ ...form, ...patch });
  const save = async () => {
    setError(null);
    try {
      await eduApi.adminSetSubscription(center.id, {
        plan_slug: form.plan, status: form.status,
        current_period_end: form.end ? new Date(`${form.end}T23:59:59`).toISOString() : null, grace_days: form.grace,
      });
      toast.success(t("edu.ad.subSaved"));
      onDone();
      onClose();
    } catch (e) {
      setError(errorText(e));
    }
  };
  return (
    <Modal title={t("edu.ad.subTitle", { center: center.name })} onClose={onClose}>
      <ErrorBox message={error} />
      {current.loading && !current.data && current.error === null ? <RowsSkeleton rows={2} /> : (
        <div className="space-y-4">
          <p className="rounded-xl bg-card-hover p-3 text-sm text-muted">{t("edu.ad.subNote")}</p>
          <Field label={t("edu.ad.subPlan")}>
            <select className={inputCls} value={form.plan} onChange={(e) => set({ plan: e.target.value })}>
              {plans.filter((p) => p.is_active || p.slug === form.plan).map((p) => <option key={p.id} value={p.slug}>{p.name}</option>)}
            </select>
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t("edu.ad.subStatus")}>
              <select className={inputCls} value={form.status} onChange={(e) => set({ status: e.target.value })}>
                {STATUSES.map((s) => <option key={s} value={s}>{t(`edu.bl.s.${s}` as const)}</option>)}
              </select>
            </Field>
            <Field label={t("edu.ad.subEnd")}><input type="date" className={inputCls} value={form.end} onChange={(e) => set({ end: e.target.value })} /></Field>
          </div>
          <Field label={t("edu.ad.subGrace")}><input type="number" min={0} max={60} className={inputCls} value={form.grace} onChange={(e) => set({ grace: Math.min(60, Math.max(0, Number(e.target.value) || 0)) })} /></Field>
          <div className="flex justify-end gap-2">
            <button type="button" className="btn-ghost focusable" onClick={onClose}>{t("edu.cancel")}</button>
            <button type="button" className="btn-primary focusable" onClick={save} disabled={!form.plan}>{t("edu.ad.save")}</button>
          </div>
        </div>
      )}
    </Modal>
  );
}

/** Edits one plan's limits, features and indicative price. Empty limit = unlimited. */
function PlanCard({ plan, onSaved }: { plan: PlanInfo; onSaved: () => void }) {
  const { t } = useLanguage();
  const toast = useToast();
  const [f, setF] = useState({
    students: plan.max_students?.toString() ?? "", staff: plan.max_staff?.toString() ?? "", price: plan.price_monthly_uzs?.toString() ?? "",
    features: plan.features, active: plan.is_active,
  });
  const [error, setError] = useState<string | null>(null);
  const num = (v: string) => (v.trim() === "" ? null : Math.max(0, Math.floor(Number(v))) || null);
  const save = async () => {
    setError(null);
    try {
      await eduApi.adminUpdatePlan(plan.id, {
        max_students: num(f.students), max_staff: num(f.staff), price_monthly_uzs: num(f.price), features: f.features, is_active: f.active,
      });
      toast.success(t("edu.ad.planSaved"));
      onSaved();
    } catch (e) {
      setError(errorText(e));
    }
  };
  return (
    <section className="card p-5">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h3 className="text-lg font-bold text-ink">{plan.name}</h3>
        <label className="flex cursor-pointer items-center gap-2 text-sm text-ink">
          <input type="checkbox" className="h-4 w-4 accent-[rgb(var(--primary))]" checked={f.active} onChange={(e) => setF({ ...f, active: e.target.checked })} /> {t("edu.ad.planActive")}
        </label>
      </div>
      <ErrorBox message={error} />
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label={t("edu.ad.planStudents")} hint={t("edu.ad.unlimitedHint")}><input type="number" min={1} className={inputCls} value={f.students} onChange={(e) => setF({ ...f, students: e.target.value })} /></Field>
        <Field label={t("edu.ad.planStaff")} hint={t("edu.ad.unlimitedHint")}><input type="number" min={1} className={inputCls} value={f.staff} onChange={(e) => setF({ ...f, staff: e.target.value })} /></Field>
        <Field label={t("edu.ad.planPrice")}><input type="number" min={0} className={inputCls} value={f.price} onChange={(e) => setF({ ...f, price: e.target.value })} /></Field>
      </div>
      <ul className="mt-4 grid gap-2 sm:grid-cols-2">
        {FEATURE_LIST.map((feat) => (
          <li key={feat}>
            <label className="flex cursor-pointer items-center gap-2.5 text-sm text-ink">
              <input type="checkbox" className="h-4 w-4 accent-[rgb(var(--primary))]" checked={f.features.includes(feat)}
                onChange={(e) => setF({ ...f, features: e.target.checked ? [...f.features, feat] : f.features.filter((x) => x !== feat) })} /> {t(FEATURE_KEY[feat])}
            </label>
          </li>
        ))}
      </ul>
      <div className="mt-4 flex justify-end"><button type="button" className="btn-primary focusable" onClick={save}>{t("edu.ad.save")}</button></div>
    </section>
  );
}

/** Parent Telegram queue health for the Super Admin: counts by status and what went wrong. */
function DeliveriesPanel() {
  const { t } = useLanguage();
  const report = useAsync(() => eduApi.adminParentDeliveries(), []);
  if (report.loading && !report.data) return <RowsSkeleton rows={2} />;
  if (!report.data) return <ErrorBox message={report.error} />;
  return (
    <div className="space-y-5">
      <section className="card p-5">
        <h3 className="mb-3 font-bold text-ink">{t("edu.ad.dCounts")}</h3>
        <p className="flex flex-wrap gap-3 text-sm">
          {["queued", "sent", "failed", "skipped"].map((s) => <span key={s} className="rounded-full bg-card-hover px-3 py-1 text-ink"><b>{report.data?.counts[s] ?? 0}</b> {s}</span>)}
        </p>
      </section>
      <section className="card divide-y divide-line">
        <h3 className="p-5 pb-3 font-bold text-ink">{t("edu.ad.dProblems")}</h3>
        {report.data.problems.length === 0 && <p className="p-5 text-sm text-muted">{t("edu.ad.dNone")}</p>}
        {report.data.problems.map((d) => (
          <div key={d.id} className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 text-sm">
            <span className="text-ink">{d.event} · {d.guardian_email_masked}<span className="block text-xs text-muted">{d.last_error ?? "—"}</span></span>
            <span className="flex items-center gap-2 text-xs text-muted">{t("edu.ad.dAttempts", { n: d.attempts })} · {dateTime(d.created_at)} <StatusBadge status={d.status === "failed" ? "rejected" : "pending"} /></span>
          </div>
        ))}
      </section>
    </div>
  );
}

export default function AdminEducationPage() {
  const toast = useToast();
  const { t } = useLanguage();
  const confirm = useConfirm();
  const [tab, setTab] = useState<"pending" | "centers" | "plans" | "telegram">("pending");
  const [rejecting, setRejecting] = useState<AdminApplication | null>(null);
  const [note, setNote] = useState("");
  const apps = useAsync(() => eduApi.adminApplications("pending"), []);
  const centers = useAsync(() => eduApi.adminCenters(), []);
  const plans = useAsync(() => eduApi.adminPlans(), []);
  const [subFor, setSubFor] = useState<AdminCenter | null>(null);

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
        {([["pending", `${t("edu.ad.tabApps")}${apps.data ? ` (${apps.data.length})` : ""}`], ["centers", t("edu.ad.tabCenters")], ["plans", t("edu.ad.tabPlans")], ["telegram", t("edu.ad.tabTelegram")]] as const).map(([k, label]) => (
          <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={`focusable rounded-xl px-4 py-2.5 text-base font-semibold ${tab === k ? "bg-primary text-on-primary" : "bg-card-hover text-muted"}`}>{label}</button>
        ))}
      </div>
      <ErrorBox message={apps.error ?? centers.error ?? plans.error} />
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
      ) : tab === "telegram" ? (
        <DeliveriesPanel />
      ) : tab === "plans" ? (
        plans.loading && !plans.data ? <RowsSkeleton /> : <div className="space-y-4">{plans.data?.map((p) => <PlanCard key={`${p.id}-${p.max_students}-${p.max_staff}-${p.features.join()}`} plan={p} onSaved={plans.reload} />)}</div>
      ) : centers.loading && !centers.data ? <RowsSkeleton /> : (
        <div className="card divide-y divide-line">
          {centers.data?.length === 0 && <p className="p-6 text-center text-muted">{t("edu.ad.noCenters")}</p>}
          {centers.data?.map((c) => (
            <div key={c.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
              <span className="flex items-center gap-3"><CenterLogo src={c.logo_url} name={c.name} /><span><span className="block font-semibold text-ink">{c.name}</span><span className="block text-sm text-muted">{t("edu.ad.members", { n: c.member_count })} · {c.plan_slug ? `${c.plan_slug} (${c.subscription_status})` : t("edu.ad.noPlan")} · {dateTime(c.created_at)}</span></span></span>
              <span className="flex items-center gap-3"><StatusBadge status={c.status} /><button type="button" className="btn-ghost focusable" onClick={() => setSubFor(c)}>{t("edu.ad.manageSub")}</button><button type="button" className="btn-ghost focusable" onClick={() => toggle(c.id, c.status)}>{c.status === "active" ? t("edu.ad.block") : t("edu.ad.activate")}</button></span>
            </div>
          ))}
        </div>
      )}
      {subFor && plans.data && <SubscriptionModal center={subFor} plans={plans.data} onClose={() => setSubFor(null)} onDone={centers.reload} />}
      {rejecting && (
        <Modal title={t("edu.ad.rejectTitle")} onClose={() => setRejecting(null)}>
          <Field label={t("edu.ad.reasonLabel")}><textarea rows={3} maxLength={1000} className={inputCls} value={note} onChange={(e) => setNote(e.target.value)} /></Field>
          <div className="mt-4 flex justify-end gap-2"><button type="button" className="btn-ghost focusable" onClick={() => setRejecting(null)}>{t("edu.cancel")}</button><button type="button" className="btn-primary focusable" onClick={reject}>{t("edu.home.rejectBtn")}</button></div>
        </Modal>
      )}
    </AdminPage>
  );
}
