"use client";

import { useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { CenterLogo, ErrorBox, ROLE_KEY } from "@/components/education/ui";
import { useLanguage } from "@/components/providers/LanguageProvider";
import { useAsync } from "@/lib/hooks/useAsync";
import { dateTime, eduApi, errorText } from "@/lib/educationApi";

export default function JoinPage() {
  const { t } = useLanguage();
  const { token } = useParams<{ token: string }>();
  const router = useRouter();
  const { data, loading, error } = useAsync(() => eduApi.linkPreview(token), [token]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const join = async () => {
    setBusy(true);
    try {
      const r = await eduApi.acceptLink(token);
      router.replace(`/education/${r.center_id}`);
    } catch (e) {
      setErr(errorText(e));
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto w-full max-w-md pt-8">
      <div className="card p-6 text-center">
        {loading ? (
          <div className="skeleton mx-auto h-24 w-full" />
        ) : error || !data ? (
          <>
            <p className="text-lg font-bold text-ink">{t("edu.join.bad")}</p>
            <p className="mt-1 text-sm text-muted">{t("edu.join.badHint")}</p>
          </>
        ) : (
          <>
            <div className="flex justify-center"><CenterLogo src={data.center_logo_url} name={data.center_name} size={72} /></div>
            <p className="mt-4 text-xl font-bold text-ink">{data.center_name}</p>
            <p className="mt-1 text-sm text-muted">
              {t("edu.join.invitedAs", { role: ROLE_KEY[data.role] ? t(ROLE_KEY[data.role]).toLowerCase() : data.role, group: data.group_name ? t("edu.join.group", { name: data.group_name }) : "" })}
            </p>
            <p className="mt-1 text-xs text-muted">{t("edu.join.until", { date: dateTime(data.expires_at) })}</p>
            <ErrorBox message={err} />
            <button type="button" className="btn-primary focusable mt-5 w-full" disabled={busy} onClick={join}>
              {busy ? t("edu.join.joining") : t("edu.join.join")}
            </button>
          </>
        )}
      </div>
    </div>
  );
}
