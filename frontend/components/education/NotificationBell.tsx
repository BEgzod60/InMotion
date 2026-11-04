"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Bell } from "lucide-react";
import { eduApi, type Notice } from "@/lib/educationApi";
import { noticeText } from "@/components/education/noticeText";
import { timeAgo } from "@/components/education/ui";
import { useLanguage } from "@/components/providers/LanguageProvider";

const POLL_MS = 60_000;

/** Bell with unread badge. The count is polled once a minute and refreshed
    whenever the menu opens; clicking a notice marks it read and goes to its page. */
export function NotificationBell() {
  const router = useRouter();
  const { t } = useLanguage();
  const [open, setOpen] = useState(false);
  const [unread, setUnread] = useState(0);
  const [items, setItems] = useState<Notice[] | null>(null);
  const ref = useRef<HTMLDivElement>(null);

  const refreshCount = useCallback(() => {
    eduApi.unreadCount().then((r) => setUnread(r.unread_count)).catch(() => undefined);
  }, []);

  useEffect(() => {
    refreshCount();
    const id = window.setInterval(() => {
      if (document.visibilityState === "visible") refreshCount();
    }, POLL_MS);
    return () => window.clearInterval(id);
  }, [refreshCount]);

  useEffect(() => {
    if (!open) return;
    eduApi
      .notices({ limit: 8 })
      .then((p) => {
        setItems(p.items);
        setUnread(p.unread_count);
      })
      .catch(() => setItems([]));
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const openNotice = async (n: Notice) => {
    setOpen(false);
    if (!n.read) {
      setUnread((c) => Math.max(0, c - 1));
      eduApi.markRead(n.id).catch(() => undefined);
    }
    router.push(n.action_url ?? "/app/notifications");
  };

  const readAll = async () => {
    await eduApi.markAllRead().catch(() => undefined);
    setUnread(0);
    setItems((list) => list?.map((n) => ({ ...n, read: true })) ?? null);
  };

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={unread > 0 ? t("edu.bell.unread", { n: unread }) : t("edu.bell.title")}
        className="focusable relative rounded-xl p-2.5 text-muted transition-colors hover:bg-card-hover hover:text-ink"
      >
        <Bell className="h-[18px] w-[18px]" />
        {unread > 0 && (
          <span className="absolute right-1 top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-bold leading-none text-on-primary">
            {unread > 9 ? "9+" : unread}
          </span>
        )}
      </button>

      {open && (
        <div
          role="menu"
          className="fixed inset-x-3 top-16 z-50 animate-fade-up overflow-hidden rounded-2xl border border-line bg-card shadow-lift sm:absolute sm:inset-x-auto sm:right-0 sm:top-full sm:mt-2 sm:w-96"
        >
          <div className="flex items-center justify-between border-b border-line px-4 py-3">
            <p className="text-sm font-semibold text-ink">{t("edu.bell.title")}</p>
            {unread > 0 && (
              <button type="button" onClick={readAll} className="focusable rounded text-xs font-medium text-primary hover:underline">
                {t("edu.bell.readAll")}
              </button>
            )}
          </div>
          <div className="max-h-[60vh] overflow-y-auto">
            {items === null ? (
              <p className="px-4 py-8 text-center text-sm text-muted">{t("edu.bell.loading")}</p>
            ) : items.length === 0 ? (
              <p className="px-4 py-8 text-center text-sm text-muted">{t("edu.bell.empty")}</p>
            ) : (
              items.map((n) => {
                const text = noticeText(n, t);
                return (
                <button
                  key={n.id}
                  type="button"
                  role="menuitem"
                  onClick={() => openNotice(n)}
                  className="focusable flex w-full gap-3 border-b border-line px-4 py-3 text-left last:border-0 hover:bg-card-hover"
                >
                  <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${n.read ? "bg-transparent" : "bg-primary"}`} aria-hidden />
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-semibold text-ink">{text.title}</span>
                    <span className="mt-0.5 line-clamp-2 whitespace-pre-line text-xs text-muted">{text.message}</span>
                    <span className="mt-1 block text-[11px] text-muted">{timeAgo(n.created_at, t)}</span>
                  </span>
                </button>
                );
              })
            )}
          </div>
          <Link
            href="/app/notifications"
            onClick={() => setOpen(false)}
            className="block border-t border-line px-4 py-2.5 text-center text-sm font-medium text-primary hover:bg-card-hover"
          >
            {t("edu.bell.viewAll")}
          </Link>
        </div>
      )}
    </div>
  );
}
