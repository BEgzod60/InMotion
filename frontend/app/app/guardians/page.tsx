"use client";

import { useState } from "react";
import { Copy, KeyRound } from "lucide-react";
import { useConfirm, useToast } from "@/components/admin/AdminProviders";
import { LinkBadge, relationLabel } from "@/components/education/guardian";
import { ErrorBox, RowsSkeleton, stagger, timeAgo } from "@/components/education/ui";
import { useLanguage } from "@/components/providers/LanguageProvider";
import { Avatar } from "@/components/ui/Avatar";
import { EmptyState } from "@/components/ui/EmptyState";
import { PageHeader } from "@/components/ui/PageHeader";
import { useAsync } from "@/lib/hooks/useAsync";
import { eduApi, errorText } from "@/lib/educationApi";

/** The student decides who may follow their results: make a one-time code, confirm, decline or end links. */
export default function GuardiansPage() {
  const { t } = useLanguage();
  const toast = useToast();
  const confirm = useConfirm();
  const list = useAsync(() => eduApi.myGuardians(), []);
  const [code, setCode] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const makeCode = async () => {
    setBusy(true);
    setError(null);
    try {
      setCode((await eduApi.makeGuardianCode()).code);
    } catch (e) {
      setError(errorText(e));
    }
    setBusy(false);
  };
  const act = async (id: string, kind: "confirm" | "reject" | "revoke") => {
    if (kind === "revoke" && !(await confirm({ title: t("edu.gd.revokeTitle"), message: t("edu.gd.revokeMsg"), confirmLabel: t("edu.gd.revoke"), danger: true }))) return;
    try {
      await eduApi.guardianAct(id, kind);
      toast.success(t(kind === "confirm" ? "edu.gd.confirmed" : kind === "reject" ? "edu.gd.rejected" : "edu.gd.revoked"));
      list.reload();
    } catch (e) {
      toast.error(errorText(e));
    }
  };

  return (
    <div className="mx-auto w-full max-w-3xl">
      <PageHeader icon="ShieldCheck" title={t("edu.gd.title")} description={t("edu.gd.sub")} />
      <ErrorBox message={error ?? list.error} />

      <section className="card mb-6 p-5">
        <p className="text-sm text-muted">{t("edu.gd.codeHint")}</p>
        {code ? (
          <div className="mt-3 rounded-xl bg-card-hover p-4 text-center">
            <p className="text-xs text-muted">{t("edu.gd.codeShown")}</p>
            <p className="mt-1 font-mono text-3xl font-extrabold tracking-[0.25em] text-ink">{code}</p>
            <button type="button" className="btn-ghost focusable mt-3" onClick={async () => { await navigator.clipboard.writeText(code); toast.success(t("edu.copied")); }}><Copy className="h-4 w-4" aria-hidden /> {t("edu.copy")}</button>
          </div>
        ) : (
          <button type="button" className="btn-primary focusable mt-3" disabled={busy} onClick={makeCode}><KeyRound className="h-4 w-4" aria-hidden /> {t("edu.gd.makeCode")}</button>
        )}
        <p className="mt-3 text-xs text-muted">{t("edu.gd.who")}</p>
      </section>

      {list.loading && !list.data ? <RowsSkeleton rows={2} /> : list.data && list.data.length === 0 ? (
        <EmptyState icon="ShieldCheck" title={t("edu.gd.empty")} />
      ) : (
        <div className="space-y-3">
          {list.data?.map((l, i) => (
            <article key={l.link_id} className="card edu-rise p-4" style={stagger(i)}>
              <div className="flex flex-wrap items-center gap-3">
                <Avatar name={l.guardian_name} src={l.guardian_avatar_url} className="h-11 w-11 rounded-full" />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold text-ink">{l.guardian_name ?? "—"} <span className="font-normal text-muted">· {relationLabel(t, l.relationship)}</span></p>
                  <p className="truncate text-xs text-muted">{l.guardian_email_masked} · {timeAgo(l.created_at, t)} · {l.center_name ? t("edu.gd.scopeCenter", { center: l.center_name }) : t("edu.gd.scopeAll")}</p>
                </div>
                <LinkBadge status={l.status} />
              </div>
              <div className="mt-3 flex flex-wrap items-center justify-end gap-3">
                {l.status === "verification_required" && <span className="mr-auto text-xs text-muted">{t("edu.gd.centerWait")}</span>}
                {l.status === "pending" && <button type="button" className="btn-primary focusable" onClick={() => act(l.link_id, "confirm")}>{t("edu.gd.confirm")}</button>}
                {(l.status === "pending" || l.status === "verification_required") && <button type="button" className="btn-ghost focusable" onClick={() => act(l.link_id, "reject")}>{t("edu.gd.reject")}</button>}
                {l.status === "active" && <button type="button" className="focusable rounded text-sm text-red-500 hover:underline" onClick={() => act(l.link_id, "revoke")}>{t("edu.gd.revoke")}</button>}
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
