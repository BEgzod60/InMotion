"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Building2, CalendarClock, Plus } from "lucide-react";
import { useConfirm, useToast } from "@/components/admin/AdminProviders";
import { CenterLogo, ErrorBox, ROLE_KEY, RowsSkeleton, StatusBadge, stagger } from "@/components/education/ui";
import { useLanguage } from "@/components/providers/LanguageProvider";
import { EmptyState } from "@/components/ui/EmptyState";
import { useAsync } from "@/lib/hooks/useAsync";
import { dateTime, eduApi, errorText, type Invitation } from "@/lib/educationApi";

function InvitationCard({ inv, onDone }: { inv: Invitation; onDone: () => void }) {
  const toast = useToast();
  const { t } = useLanguage();
  const confirm = useConfirm();
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  const accept = async () => {
    setBusy(true);
    try {
      const r = await eduApi.acceptInvitation(inv.id);
      toast.success(t("edu.home.accepted"));
      router.push(`/education/${r.center_id}`);
    } catch (e) {
      toast.error(errorText(e));
      setBusy(false);
      onDone();
    }
  };
  const reject = async () => {
    if (!(await confirm({ title: t("edu.home.rejectTitle"), message: t("edu.home.rejectMsg", { name: inv.center_name }), confirmLabel: t("edu.home.rejectBtn"), danger: true }))) return;
    setBusy(true);
    try {
      await eduApi.rejectInvitation(inv.id);
      toast.success(t("edu.home.rejected"));
    } catch (e) {
      toast.error(errorText(e));
    }
    onDone();
  };

  return (
    <div id={`inv-${inv.id}`} className="card edu-rise edu-lift p-5">
      <div className="flex items-start gap-3">
        <CenterLogo src={inv.center_logo_url} name={inv.center_name} />
        <div className="min-w-0">
          <p className="font-bold text-ink">{inv.center_name}</p>
          <p className="text-sm text-muted">
            {inv.role === "teacher" ? t("edu.home.asTeacher") : inv.role === "admin" ? t("edu.home.asAdmin") : inv.role === "group_manager" ? t("edu.home.asManager") : inv.group_name ? t("edu.home.toGroup", { name: inv.group_name }) : t("edu.home.toCenter")}
          </p>
        </div>
      </div>
      {inv.tests.length > 0 && (
        <ul className="mt-3 space-y-1 rounded-xl bg-card-hover p-3 text-sm text-ink">
          {inv.tests.map((it) => (
            <li key={it.title}>
              {t("edu.home.testLine", { title: it.title, q: it.questions, m: it.minutes })}
            </li>
          ))}
        </ul>
      )}
      <p className="mt-3 flex items-center gap-1.5 text-xs text-muted">
        <CalendarClock className="h-3.5 w-3.5" /> {t("edu.home.expires", { date: dateTime(inv.expires_at) })}
      </p>
      <div className="mt-4 flex flex-wrap gap-2">
        <button type="button" className="btn-primary focusable" disabled={busy} onClick={accept}>{t("edu.home.accept")}</button>
        <button type="button" className="btn-ghost focusable" disabled={busy} onClick={reject}>{t("edu.home.rejectBtn")}</button>
      </div>
    </div>
  );
}

function EducationHome() {
  const { t } = useLanguage();
  const params = useSearchParams();
  const highlight = params.get("invitation");
  const centers = useAsync(() => eduApi.centers(), []);
  const invitations = useAsync(() => eduApi.myInvitations(), []);
  const applications = useAsync(() => eduApi.myApplications(), []);
  const pending = applications.data?.find((a) => a.status === "pending");
  const lastRejected = !pending ? applications.data?.find((a) => a.status === "rejected") : undefined;
  const sortedInvites = [...(invitations.data ?? [])].sort((a) => (a.id === highlight ? -1 : 1));

  return (
    <div className="mx-auto w-full max-w-5xl">
      <section className="edu-hero edu-rise mb-8 rounded-3xl p-6 text-white sm:p-9">
        <div className="relative z-10 max-w-xl">
          <h1 className="text-3xl font-extrabold tracking-tight sm:text-4xl">InMotion Education</h1>
          <p className="mt-2 text-white/80">{t("edu.home.heroText")}</p>
          {!pending && (
            <Link href="/education/apply" className="btn-gold focusable mt-5">
              <Plus className="h-4 w-4" /> {t("edu.home.openCenter")}
            </Link>
          )}
        </div>
      </section>
      <ErrorBox message={centers.error ?? invitations.error} />

      {pending && (
        <div className="card mb-6 flex flex-wrap items-center justify-between gap-3 p-5">
          <div>
            <p className="font-semibold text-ink">{t("edu.home.appUnderReview", { name: pending.name })}</p>
            <p className="text-sm text-muted">{t("edu.home.appSent", { date: dateTime(pending.created_at) })}</p>
          </div>
          <StatusBadge status="pending" />
        </div>
      )}
      {lastRejected && (
        <div className="card mb-6 p-5">
          <div className="flex items-center justify-between gap-3">
            <p className="font-semibold text-ink">{t("edu.home.appRejected", { name: lastRejected.name })}</p>
            <StatusBadge status="rejected" />
          </div>
          {lastRejected.review_note && <p className="mt-1 text-sm text-muted">{t("edu.home.reason", { note: lastRejected.review_note })}</p>}
        </div>
      )}

      {sortedInvites.length > 0 && (
        <section className="mb-8" aria-label={t("edu.home.invites")}>
          <h2 className="mb-3 text-lg font-bold text-ink">{t("edu.home.invites")}</h2>
          <div className="grid gap-4 md:grid-cols-2">
            {sortedInvites.map((inv) => (
              <InvitationCard key={inv.id} inv={inv} onDone={() => { invitations.reload(); centers.reload(); }} />
            ))}
          </div>
        </section>
      )}

      <section aria-label={t("edu.home.myCenters")}>
        <h2 className="mb-3 text-lg font-bold text-ink">{t("edu.home.myCenters")}</h2>
        {centers.loading && !centers.data ? (
          <RowsSkeleton rows={2} />
        ) : centers.data && centers.data.length === 0 ? (
          <EmptyState
            icon="GraduationCap"
            title={t("edu.home.noCenters")}
            description={t("edu.home.noCentersHint")}
            action={!pending ? <Link href="/education/apply" className="btn-primary focusable mt-2">{t("edu.home.openCenter")}</Link> : undefined}
          />
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {centers.data?.map((c, i) => (
              <Link
                key={c.id}
                style={stagger(i)}
                href={c.my_role === "student" ? `/education/${c.id}` : `/education/manage/${c.id}`}
                className="card edu-rise edu-lift focusable flex items-center gap-4 p-5"
              >
                <CenterLogo src={c.logo_url} name={c.name} size={56} />
                <div className="min-w-0">
                  <p className="truncate text-lg font-bold text-ink">{c.name}</p>
                  <p className="flex items-center gap-1.5 text-sm text-muted">
                    <Building2 className="h-3.5 w-3.5" /> {t(ROLE_KEY[c.my_role])}
                  </p>
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

export default function Page() {
  return (
    <Suspense fallback={<RowsSkeleton />}>
      <EducationHome />
    </Suspense>
  );
}
