"use client";

import { useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { CenterLogo, ErrorBox, ROLE_LABEL } from "@/components/education/ui";
import { useAsync } from "@/lib/hooks/useAsync";
import { dateTime, eduApi, errorText } from "@/lib/educationApi";

export default function JoinPage() {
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
            <p className="text-lg font-bold text-ink">Havola yaroqsiz</p>
            <p className="mt-1 text-sm text-muted">Havola muddati tugagan yoki bekor qilingan. Markaz administratoridan yangisini so&apos;rang.</p>
          </>
        ) : (
          <>
            <div className="flex justify-center"><CenterLogo src={data.center_logo_url} name={data.center_name} size={72} /></div>
            <p className="mt-4 text-xl font-bold text-ink">{data.center_name}</p>
            <p className="mt-1 text-sm text-muted">
              Sizni {ROLE_LABEL[data.role]?.toLowerCase()} sifatida taklif qilmoqda{data.group_name ? ` (${data.group_name} guruhi)` : ""}.
            </p>
            <p className="mt-1 text-xs text-muted">Havola muddati: {dateTime(data.expires_at)}</p>
            <ErrorBox message={err} />
            <button type="button" className="btn-primary focusable mt-5 w-full" disabled={busy} onClick={join}>
              {busy ? "Qo'shilmoqda…" : "Qo'shilish"}
            </button>
          </>
        )}
      </div>
    </div>
  );
}
