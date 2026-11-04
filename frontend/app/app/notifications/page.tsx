"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Bell } from "lucide-react";
import { useLanguage } from "@/components/providers/LanguageProvider";
import { EmptyState } from "@/components/ui/EmptyState";
import { PageHeader } from "@/components/ui/PageHeader";
import { noticeText } from "@/components/education/noticeText";
import { ErrorBox, Pager, RowsSkeleton, timeAgo } from "@/components/education/ui";
import { useAsync } from "@/lib/hooks/useAsync";
import { eduApi, errorText, type Notice } from "@/lib/educationApi";

const PAGE = 20;

export default function NotificationsPage() {
  const router = useRouter();
  const { t } = useLanguage();
  const [offset, setOffset] = useState(0);
  const [unreadOnly, setUnreadOnly] = useState(false);
  const { data, loading, error, reload } = useAsync(() => eduApi.notices({ limit: PAGE, offset, unread_only: unreadOnly }), [offset, unreadOnly]);

  const prefs = useAsync(() => eduApi.preferences(), []);
  const [prefError, setPrefError] = useState<string | null>(null);
  const toggleTelegram = async (on: boolean) => {
    setPrefError(null);
    try {
      await eduApi.setPreferences(on);
      prefs.reload();
    } catch (e) {
      setPrefError(errorText(e));
    }
  };

  const open = async (n: Notice) => {
    if (!n.read) await eduApi.markRead(n.id).catch(() => undefined);
    if (n.action_url) router.push(n.action_url);
    else reload();
  };

  return (
    <div className="mx-auto w-full max-w-3xl">
      <PageHeader
        icon="Bell"
        title={t("edu.nav.notifications")}
        description={data ? t("edu.nf.unreadCount", { n: data.unread_count }) : undefined}
        actions={
          <div className="flex gap-2">
            <button type="button" className="btn-ghost focusable" onClick={() => { setOffset(0); setUnreadOnly((v) => !v); }}>
              {unreadOnly ? t("edu.nf.all") : t("edu.nf.unread")}
            </button>
            <button type="button" className="btn-ghost focusable" onClick={async () => { await eduApi.markAllRead(); reload(); }}>
              {t("edu.nf.readAll")}
            </button>
          </div>
        }
      />
      <ErrorBox message={error ?? prefError} />
      {prefs.data && (
        <label className="card edu-rise mb-4 flex cursor-pointer items-center justify-between gap-4 p-4">
          <span>
            <span className="block text-sm font-semibold text-ink">{t("edu.nf.tgTitle")}</span>
            <span className="block text-xs text-muted">{prefs.data.telegram_linked ? t("edu.nf.tgOn") : t("edu.nf.tgOff")}</span>
          </span>
          <input type="checkbox" role="switch" className="h-5 w-5 accent-[rgb(var(--primary))]" checked={prefs.data.telegram_notifications} disabled={!prefs.data.telegram_linked && !prefs.data.telegram_notifications} onChange={(e) => toggleTelegram(e.target.checked)} />
        </label>
      )}
      {loading && !data ? (
        <RowsSkeleton />
      ) : data && data.items.length === 0 ? (
        <EmptyState icon="Bell" title={t("edu.nf.none")} description={t("edu.nf.noneHint")} />
      ) : (
        <div className="card edu-rise divide-y divide-line overflow-hidden">
          {data?.items.map((n) => {
            const text = noticeText(n, t);
            return (
            <button key={n.id} type="button" onClick={() => open(n)} className="focusable flex w-full gap-3 px-4 py-4 text-left hover:bg-card-hover sm:px-5">
              <Bell className={`mt-0.5 h-5 w-5 shrink-0 ${n.read ? "text-muted" : "text-primary"}`} />
              <span className="min-w-0 flex-1">
                <span className={`block text-sm text-ink ${n.read ? "font-medium" : "font-bold"}`}>{text.title}</span>
                <span className="mt-1 block whitespace-pre-line text-sm text-muted">{text.message}</span>
                <span className="mt-1.5 block text-xs text-muted">{timeAgo(n.created_at, t)}</span>
              </span>
              {!n.read && <span className="mt-2 h-2 w-2 shrink-0 rounded-full bg-primary" aria-label={t("edu.nf.unreadAria")} />}
            </button>
            );
          })}
        </div>
      )}
      {data && <Pager total={data.total} limit={data.limit} offset={data.offset} onChange={setOffset} />}
      <p className="sr-only" aria-live="polite">{loading ? t("edu.nf.loadingLive") : ""}</p>
    </div>
  );
}
