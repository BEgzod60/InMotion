"use client";

import { useEffect, useState } from "react";
import { Check, Copy, FileSpreadsheet, Search } from "lucide-react";
import { useToast } from "@/components/admin/AdminProviders";
import { ErrorBox, Field, Modal, inputCls } from "@/components/education/ui";
import { eduApi, errorText, type Group, type UserHit } from "@/lib/educationApi";

/** Invite existing users (search, multi-select) or create a shareable link. */
export function InviteModal({
  centerId,
  role,
  groups,
  onClose,
  onDone,
}: {
  centerId: string;
  role: "student" | "teacher";
  groups: Group[];
  onClose: () => void;
  onDone: () => void;
}) {
  const toast = useToast();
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
      const r = await eduApi.invite(centerId, { user_ids: Object.keys(picked), role, group_id: groupId || null });
      toast.success(`${r.created} ta taklif yuborildi${r.skipped ? `, ${r.skipped} tasi o'tkazib yuborildi` : ""}`);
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
      const r = await eduApi.inviteLink(centerId, { role, group_id: groupId || null, expires_in_days: days });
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
      setBulk(await eduApi.bulkInvite(centerId, file, role, groupId || null));
      onDone();
    } catch (e) {
      setError(errorText(e));
    }
    setBusy(false);
  };

  const groupSelect = (
    <Field label="Guruh" hint={role === "student" ? "Qabul qilganda shu guruhga qo'shiladi" : "Ixtiyoriy: shu guruh o'qituvchisi bo'ladi"}>
      <select className={inputCls} value={groupId} onChange={(e) => setGroupId(e.target.value)}>
        <option value="">Guruhsiz</option>
        {groups.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
      </select>
    </Field>
  );

  return (
    <Modal title={role === "teacher" ? "O'qituvchi taklif qilish" : "O'quvchi taklif qilish"} onClose={onClose} wide>
      <div className="mb-4 flex gap-2" role="tablist">
        {(["search", "link", "file"] as const).map((t) => (
          <button key={t} role="tab" aria-selected={tab === t} type="button" onClick={() => setTab(t)} className={`focusable rounded-xl px-4 py-2 text-sm font-semibold ${tab === t ? "bg-primary text-on-primary" : "bg-card-hover text-muted"}`}>
            {t === "search" ? "Qidirish" : t === "link" ? "Havola orqali" : "CSV / XLSX"}
          </button>
        ))}
      </div>
      <ErrorBox message={error} />
      {tab === "file" ? (
        <div className="space-y-4">
          <p className="text-sm text-muted">Fayldagi har bir qatordan birinchi email olinadi (500 tagacha). Faqat UPscore&apos;da ro&apos;yxatdan o&apos;tgan foydalanuvchilarga taklif yuboriladi.</p>
          {groupSelect}
          <label className={`btn-ghost focusable cursor-pointer ${busy ? "pointer-events-none opacity-60" : ""}`}>
            <FileSpreadsheet className="h-4 w-4" /> {busy ? "Yuklanmoqda…" : "Fayl tanlash (.csv, .xlsx)"}
            <input type="file" accept=".csv,.xlsx,.txt" className="sr-only" disabled={busy} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) uploadList(f); }} />
          </label>
          {bulk && (
            <div className="edu-pop rounded-xl bg-card-hover p-4 text-sm text-ink">
              <p><b>{bulk.created}</b> ta taklif yuborildi, <b>{bulk.skipped}</b> tasi o&apos;tkazib yuborildi (allaqachon a&apos;zo yoki taklif qilingan). Fayldagi emaillar: {bulk.total_rows}.</p>
              {bulk.not_found.length > 0 && <details className="mt-2"><summary className="cursor-pointer text-muted">UPscore&apos;da topilmaganlar ({bulk.not_found.length})</summary><p className="mt-1 break-all text-xs text-muted">{bulk.not_found.join(", ")}</p></details>}
            </div>
          )}
        </div>
      ) : tab === "search" ? (
        <div className="space-y-4">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
            <input className={`${inputCls} pl-9`} placeholder="Ism yoki to'liq email (kamida 3 belgi)" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
          {hits.length > 0 && (
            <ul className="max-h-52 divide-y divide-line overflow-y-auto rounded-xl border border-line">
              {hits.map((u) => (
                <li key={u.user_id}>
                  <button type="button" onClick={() => toggle(u)} className="focusable flex w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left hover:bg-card-hover">
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-medium text-ink">{u.name ?? "Ismsiz foydalanuvchi"}</span>
                      <span className="block truncate text-xs text-muted">{u.email_masked}</span>
                    </span>
                    {picked[u.user_id] && <Check className="h-4 w-4 shrink-0 text-primary" />}
                  </button>
                </li>
              ))}
            </ul>
          )}
          {q.trim().length >= 3 && hits.length === 0 && <p className="text-sm text-muted">Hech kim topilmadi (markaz a&apos;zolari ko&apos;rsatilmaydi).</p>}
          {Object.keys(picked).length > 0 && (
            <p className="text-sm text-ink">Tanlangan: {Object.values(picked).map((u) => u.name ?? "Ismsiz").join(", ")}</p>
          )}
          {groupSelect}
          <div className="flex justify-end gap-2">
            <button type="button" className="btn-ghost focusable" onClick={onClose}>Yopish</button>
            <button type="button" className="btn-primary focusable" disabled={busy || Object.keys(picked).length === 0} onClick={send}>
              {busy ? "Yuborilmoqda…" : `Taklif yuborish (${Object.keys(picked).length})`}
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {groupSelect}
          <Field label="Amal qilish muddati (kun)">
            <input type="number" min={1} max={60} className={inputCls} value={days} onChange={(e) => setDays(Math.min(60, Math.max(1, Number(e.target.value) || 1)))} />
          </Field>
          {link ? (
            <div className="rounded-xl bg-card-hover p-3">
              <p className="break-all text-sm text-ink">{link}</p>
              <p className="mt-1 text-xs text-muted">Havola faqat hozir ko&apos;rsatiladi. Uni ishonchli kanalda yuboring.</p>
              <button type="button" className="btn-ghost focusable mt-2" onClick={async () => { await navigator.clipboard.writeText(link); setCopied(true); }}>
                <Copy className="h-4 w-4" /> {copied ? "Nusxalandi" : "Nusxalash"}
              </button>
            </div>
          ) : (
            <div className="flex justify-end">
              <button type="button" className="btn-primary focusable" disabled={busy} onClick={makeLink}>{busy ? "Yaratilmoqda…" : "Havola yaratish"}</button>
            </div>
          )}
        </div>
      )}
    </Modal>
  );
}
