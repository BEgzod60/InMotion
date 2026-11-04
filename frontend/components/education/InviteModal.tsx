"use client";

import { useEffect, useState } from "react";
import { Check, Copy, FileSpreadsheet, Search } from "lucide-react";
import { useToast } from "@/components/admin/AdminProviders";
import { ErrorBox, Field, Modal, ROLE_KEY, inputCls } from "@/components/education/ui";
import { useLanguage } from "@/components/providers/LanguageProvider";
import { eduApi, errorText, type Group, type UserHit } from "@/lib/educationApi";

/** Invite existing users (search, multi-select) or create a shareable link. */
export function InviteModal({
  centerId,
  role,
  staffRoles,
  groups,
  onClose,
  onDone,
}: {
  centerId: string;
  /** "student" or a staff invite; for staff `staffRoles` lets the inviter pick the exact role. */
  role: "student" | "teacher";
  staffRoles?: ("teacher" | "group_manager" | "admin")[];
  groups: Group[];
  onClose: () => void;
  onDone: () => void;
}) {
  const toast = useToast();
  const { t } = useLanguage();
  const [staffRole, setStaffRole] = useState<"teacher" | "group_manager" | "admin">("teacher");
  const effRole = role === "student" ? "student" : staffRole;
  const [tab, setTab] = useState<"search" | "link" | "file">("search");
  const [bulk, setBulk] = useState<{ created: number; skipped: number; not_found: string[]; total_rows: number } | null>(null);
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<UserHit[]>([]);
  const [picked, setPicked] = useState<Record<string, UserHit>>({});
  const [groupId, setGroupId] = useState("");
  const [days, setDays] = useState(7);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [link, setLink] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (q.trim().length < 3) {
      setHits([]);
      return;
    }
    const id = window.setTimeout(() => {
      eduApi.searchUsers(centerId, q.trim()).then(setHits).catch((e) => setError(errorText(e)));
    }, 350);
    return () => window.clearTimeout(id);
  }, [q, centerId]);

  const toggle = (u: UserHit) =>
    setPicked((p) => {
      const next = { ...p };
      if (next[u.user_id]) delete next[u.user_id];
      else next[u.user_id] = u;
      return next;
    });

  const send = async () => {
    setBusy(true);
    setError(null);
    try {
      const r = await eduApi.invite(centerId, { user_ids: Object.keys(picked), role: effRole, group_id: groupId || null });
      toast.success(t("edu.inv.sent", { n: r.created }) + (r.skipped ? t("edu.inv.skipped", { n: r.skipped }) : ""));
      onDone();
      onClose();
    } catch (e) {
      setError(errorText(e));
      setBusy(false);
    }
  };

  const makeLink = async () => {
    setBusy(true);
    setError(null);
    try {
      const r = await eduApi.inviteLink(centerId, { role: effRole, group_id: groupId || null, expires_in_days: days });
      setLink(`${window.location.origin}/education/join/${r.token}`);
      onDone();
    } catch (e) {
      setError(errorText(e));
    }
    setBusy(false);
  };

  const uploadList = async (file: File) => {
    setBusy(true);
    setError(null);
    try {
      setBulk(await eduApi.bulkInvite(centerId, file, effRole, groupId || null));
      onDone();
    } catch (e) {
      setError(errorText(e));
    }
    setBusy(false);
  };

  const groupSelect = (
    <Field label={t("edu.inv.group")} hint={role === "student" ? t("edu.inv.groupStudentHint") : t("edu.inv.groupTeacherHint")}>
      <select className={inputCls} value={groupId} onChange={(e) => setGroupId(e.target.value)}>
        <option value="">{t("edu.inv.noGroup")}</option>
        {groups.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
      </select>
    </Field>
  );

  return (
    <Modal title={role === "student" ? t("edu.inv.titleStudent") : staffRoles && staffRoles.length > 1 ? t("edu.inv.titleStaff") : t("edu.inv.titleTeacher")} onClose={onClose} wide>
      <div className="mb-4 flex gap-2" role="tablist">
        {(["search", "link", "file"] as const).map((k) => (
          <button key={k} role="tab" aria-selected={tab === k} type="button" onClick={() => setTab(k)} className={`focusable rounded-xl px-4 py-2 text-sm font-semibold ${tab === k ? "bg-primary text-on-primary" : "bg-card-hover text-muted"}`}>
            {k === "search" ? t("edu.inv.tabSearch") : k === "link" ? t("edu.inv.tabLink") : "CSV / XLSX"}
          </button>
        ))}
      </div>
      {role !== "student" && staffRoles && staffRoles.length > 1 && (
        <div className="mb-4">
          <Field label={t("edu.inv.roleLabel")}>
            <select className={inputCls} value={staffRole} onChange={(e) => setStaffRole(e.target.value as typeof staffRole)}>
              {staffRoles.map((r) => <option key={r} value={r}>{t(ROLE_KEY[r])}</option>)}
            </select>
          </Field>
        </div>
      )}
      <ErrorBox message={error} />
      {tab === "file" ? (
        <div className="space-y-4">
          <p className="text-sm text-muted">{t("edu.inv.fileInfo")}</p>
          {groupSelect}
          <label className={`btn-ghost focusable cursor-pointer ${busy ? "pointer-events-none opacity-60" : ""}`}>
            <FileSpreadsheet className="h-4 w-4" /> {busy ? t("edu.inv.uploading") : t("edu.inv.pickFile")}
            <input type="file" accept=".csv,.xlsx,.txt" className="sr-only" disabled={busy} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) uploadList(f); }} />
          </label>
          {bulk && (
            <div className="edu-pop rounded-xl bg-card-hover p-4 text-sm text-ink">
              <p>{t("edu.inv.bulkResult", { created: bulk.created, skipped: bulk.skipped, total: bulk.total_rows })}</p>
              {bulk.not_found.length > 0 && <details className="mt-2"><summary className="cursor-pointer text-muted">{t("edu.inv.notFound", { n: bulk.not_found.length })}</summary><p className="mt-1 break-all text-xs text-muted">{bulk.not_found.join(", ")}</p></details>}
            </div>
          )}
        </div>
      ) : tab === "search" ? (
        <div className="space-y-4">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
            <input className={`${inputCls} pl-9`} placeholder={t("edu.inv.searchPh")} value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
          {hits.length > 0 && (
            <ul className="max-h-52 divide-y divide-line overflow-y-auto rounded-xl border border-line">
              {hits.map((u) => (
                <li key={u.user_id}>
                  <button type="button" onClick={() => toggle(u)} className="focusable flex w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left hover:bg-card-hover">
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-medium text-ink">{u.name ?? t("edu.inv.unnamed")}</span>
                      <span className="block truncate text-xs text-muted">{u.email_masked}</span>
                    </span>
                    {picked[u.user_id] && <Check className="h-4 w-4 shrink-0 text-primary" />}
                  </button>
                </li>
              ))}
            </ul>
          )}
          {q.trim().length >= 3 && hits.length === 0 && <p className="text-sm text-muted">{t("edu.inv.nobody")}</p>}
          {Object.keys(picked).length > 0 && (
            <p className="text-sm text-ink">{t("edu.inv.picked", { names: Object.values(picked).map((u) => u.name ?? t("edu.inv.unnamedShort")).join(", ") })}</p>
          )}
          {groupSelect}
          <div className="flex justify-end gap-2">
            <button type="button" className="btn-ghost focusable" onClick={onClose}>{t("edu.close")}</button>
            <button type="button" className="btn-primary focusable" disabled={busy || Object.keys(picked).length === 0} onClick={send}>
              {busy ? t("edu.inv.sending") : t("edu.inv.send", { n: Object.keys(picked).length })}
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {groupSelect}
          <Field label={t("edu.inv.days")}>
            <input type="number" min={1} max={60} className={inputCls} value={days} onChange={(e) => setDays(Math.min(60, Math.max(1, Number(e.target.value) || 1)))} />
          </Field>
          {link ? (
            <div className="rounded-xl bg-card-hover p-3">
              <p className="break-all text-sm text-ink">{link}</p>
              <p className="mt-1 text-xs text-muted">{t("edu.inv.linkOnce")}</p>
              <button type="button" className="btn-ghost focusable mt-2" onClick={async () => { await navigator.clipboard.writeText(link); setCopied(true); }}>
                <Copy className="h-4 w-4" /> {copied ? t("edu.copied") : t("edu.copy")}
              </button>
            </div>
          ) : (
            <div className="flex justify-end">
              <button type="button" className="btn-primary focusable" disabled={busy} onClick={makeLink}>{busy ? t("edu.inv.creating") : t("edu.inv.makeLink")}</button>
            </div>
          )}
        </div>
      )}
    </Modal>
  );
}
