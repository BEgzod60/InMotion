"use client";

import { useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { RelationSelect } from "@/components/education/guardian";
import { ErrorBox } from "@/components/education/ui";
import { useLanguage } from "@/components/providers/LanguageProvider";
import { useAsync } from "@/lib/hooks/useAsync";
import { dateTime, eduApi, errorText, type Relationship } from "@/lib/educationApi";

/** Opened from the link a study center gave a parent. Accepting only *requests* the link; the center confirms it. */
export default function ParentJoinPage() {
  const { t } = useLanguage();
  const { token } = useParams<{ token: string }>();
  const { data, loading, error } = useAsync(() => eduApi.invitePreview(token), [token]);
  const [relation, setRelation] = useState<Relationship>("mother");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const accept = async () => {
    setBusy(true);
    setErr(null);
    try {
      await eduApi.inviteAccept(token, relation);
      setDone(true);
    } catch (e) {
      setErr(errorText(e));
    }
    setBusy(false);
  };

  return (
    <div className="mx-auto w-full max-w-md pt-8">
      <div className="card p-6 text-center">
        {loading ? <div className="skeleton mx-auto h-24 w-full" /> : error || !data ? (
          <p className="text-sm text-muted">{t("edu.pj.bad")}</p>
        ) : done ? (
          <>
            <p className="text-lg font-bold text-ink">{t("edu.pj.sent")}</p>
            <Link href="/parent" className="btn-primary focusable mt-5">{t("edu.pa.title")}</Link>
          </>
        ) : (
          <>
            <p className="text-xl font-bold text-ink">{t("edu.pj.title")}</p>
            <p className="mt-2 text-sm text-ink">{t("edu.pj.line", { center: data.center_name, child: data.student_first_name })}</p>
            <p className="mt-1 text-xs text-muted">{dateTime(data.expires_at)}</p>
            <div className="mt-4 text-left"><RelationSelect value={relation} onChange={setRelation} /></div>
            <p className="mt-3 text-xs text-muted">{t("edu.pj.after")}</p>
            <div className="mt-3 text-left"><ErrorBox message={err} /></div>
            <button type="button" className="btn-primary focusable mt-3 w-full" disabled={busy} onClick={accept}>{t("edu.pj.accept")}</button>
          </>
        )}
      </div>
    </div>
  );
}
