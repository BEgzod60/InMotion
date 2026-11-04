"use client";

import { useState } from "react";
import { useParams } from "next/navigation";
import { Megaphone, Plus, Trash2 } from "lucide-react";
import { useConfirm, useToast } from "@/components/admin/AdminProviders";
import { useCenter } from "@/components/education/CenterContext";
import { ErrorBox, Field, Modal, RowsSkeleton, inputCls, stagger, timeAgo } from "@/components/education/ui";
import { useLanguage } from "@/components/providers/LanguageProvider";
import { EmptyState } from "@/components/ui/EmptyState";
import { PageHeader } from "@/components/ui/PageHeader";
import { useAsync } from "@/lib/hooks/useAsync";
import { eduApi, errorText, isManager } from "@/lib/educationApi";

export default function AnnouncementsPage() {
  const { centerId } = useParams<{ centerId: string }>();
  const center = useCenter();
  const { t } = useLanguage();
  const toast = useToast();
  const confirm = useConfirm();
  const list = useAsync(() => eduApi.announcements(centerId), [centerId]);
  const groups = useAsync(() => eduApi.groups(centerId), [centerId]);
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ title: "", body: "" });
  const [whole, setWhole] = useState(isManager(center.my_role));
  const [picked, setPicked] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await eduApi.createAnnouncement(centerId, { title: f.title.trim(), body: f.body.trim(), group_ids: whole ? null : picked });
      toast.success(t("edu.an.sent"));
      setOpen(false);
      setF({ title: "", body: "" });
      setPicked([]);
      list.reload();
    } catch (err) {
      setError(errorText(err));
    }
    setBusy(false);
  };
  const remove = async (id: string) => {
    if (!(await confirm({ title: t("edu.an.deleteTitle"), message: t("edu.an.deleteMsg"), confirmLabel: t("edu.an.delete"), danger: true }))) return;
    try {
      await eduApi.deleteAnnouncement(centerId, id);
      list.reload();
    } catch (err) {
      toast.error(errorText(err));
    }
  };

  return (
    <div>
      <PageHeader icon="Bell" title={t("edu.nav.news")} description={t("edu.an.sub")} actions={<button type="button" className="btn-primary focusable" onClick={() => setOpen(true)}><Plus className="h-4 w-4" /> {t("edu.an.new")}</button>} />
      <ErrorBox message={list.error} />
      {list.loading && !list.data ? <RowsSkeleton /> : list.data?.length === 0 ? (
        <EmptyState icon="Bell" title={t("edu.an.none")} description={t("edu.an.noneHint")} />
      ) : (
        <div className="space-y-3">
          {list.data?.map((a, i) => (
            <article key={a.id} className="card edu-rise p-5" style={stagger(i)}>
              <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 items-start gap-3"><span className="tint-blue flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"><Megaphone className="h-5 w-5" /></span><div className="min-w-0"><h2 className="font-bold text-ink">{a.title}</h2><p className="text-xs text-muted">{a.author_name ?? "—"} · {timeAgo(a.created_at, t)} · {a.group_names.length ? a.group_names.join(", ") : t("edu.xm.wholeCenter")}</p></div></div>
                <button type="button" aria-label={t("edu.an.deleteAria")} className="focusable rounded-lg p-2 text-red-500 hover:bg-card-hover" onClick={() => remove(a.id)}><Trash2 className="h-4 w-4" /></button>
              </div>
              {a.body && <p className="mt-3 whitespace-pre-line text-sm text-ink">{a.body}</p>}
            </article>
          ))}
        </div>
      )}
      {open && (
        <Modal title={t("edu.an.new")} onClose={() => setOpen(false)}>
          <ErrorBox message={error} />
          <form onSubmit={send} className="space-y-4">
            <Field label={t("edu.an.heading")}><input required minLength={3} maxLength={200} className={inputCls} value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} /></Field>
            <Field label={t("edu.an.body")}><textarea rows={4} maxLength={4000} className={inputCls} value={f.body} onChange={(e) => setF({ ...f, body: e.target.value })} /></Field>
            <fieldset>
              <legend className="mb-2 text-sm font-medium text-ink">{t("edu.an.to")}</legend>
              {isManager(center.my_role) && <label className="mb-2 flex cursor-pointer items-center gap-2.5 text-sm text-ink"><input type="checkbox" className="h-4 w-4 accent-[rgb(var(--primary))]" checked={whole} onChange={(e) => setWhole(e.target.checked)} /> {t("edu.xm.wholeCenter")}</label>}
              {!whole && <ul className="max-h-40 divide-y divide-line overflow-y-auto rounded-xl border border-line">{groups.data?.map((g) => <li key={g.id}><label className="flex cursor-pointer items-center gap-3 px-3.5 py-2.5 hover:bg-card-hover"><input type="checkbox" className="h-4 w-4 accent-[rgb(var(--primary))]" checked={picked.includes(g.id)} onChange={() => setPicked((l) => (l.includes(g.id) ? l.filter((x) => x !== g.id) : [...l, g.id]))} /><span className="text-sm text-ink">{g.name}</span></label></li>)}</ul>}
            </fieldset>
            <div className="flex justify-end gap-2"><button type="button" className="btn-ghost focusable" onClick={() => setOpen(false)}>{t("edu.cancel")}</button><button className="btn-primary focusable" disabled={busy || f.title.trim().length < 3 || (!whole && picked.length === 0)}>{busy ? t("edu.an.sending") : t("edu.an.send")}</button></div>
          </form>
        </Modal>
      )}
    </div>
  );
}
