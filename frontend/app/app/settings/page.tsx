"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useIsMiniApp } from "@/lib/hooks/useIsMiniApp";
import { PageHeader } from "@/components/ui/PageHeader";
import { Skeleton } from "@/components/ui/Skeleton";
import { useAsync } from "@/lib/hooks/useAsync";
import { useTheme } from "@/lib/hooks/useTheme";
import { api, logout, type UserOut } from "@/lib/studentApi";

export default function SettingsPage() {
  const inMiniApp = useIsMiniApp();
  const router = useRouter();
  const me = useAsync(() => api<UserOut>("/users/me"), []);
  const [theme, toggleTheme] = useTheme();
  const [linking, setLinking] = useState(false);
  const [linkUrl, setLinkUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function linkTelegram() {
    setLinking(true);
    setError(null);
    try {
      const res = await api<{ deep_link: string | null; token: string }>(
        "/users/me/link-telegram/token",
        { method: "POST" }
      );
      setLinkUrl(res.deep_link);
      if (!res.deep_link) setError("Bot username sozlanmagan — backend .env faylini tekshiring.");
    } catch {
      setError("Havola olinmadi");
    } finally {
      setLinking(false);
    }
  }

  return (
    <div className="flex flex-col gap-3 sm:gap-6">
      <PageHeader icon="Settings" title="Sozlamalar" description="Hisob va ko'rinish sozlamalari." />

      <section className="card p-4 sm:p-6">
        <h2 className="font-bold text-ink">Hisob</h2>
        {me.loading ? (
          <Skeleton className="mt-4 h-20 w-full" />
        ) : (
          <dl className="mt-4 grid gap-3 sm:grid-cols-2">
            <div>
              <dt className="text-xs text-muted">Ism</dt>
              <dd className="text-sm font-medium text-ink">{me.data?.name ?? "—"}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted">Email</dt>
              <dd className="text-sm font-medium text-ink">{me.data?.email ?? "—"}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted">Telefon</dt>
              <dd className="text-sm font-medium text-ink">{me.data?.phone ?? "—"}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted">Ball</dt>
              <dd className="text-sm font-medium text-ink">{me.data?.points ?? 0}</dd>
            </div>
          </dl>
        )}
      </section>

      <section className="card flex flex-wrap items-center justify-between gap-3 p-4 sm:gap-4 sm:p-6">
        <div>
          <h2 className="font-bold text-ink">Ko&apos;rinish</h2>
          <p className="mt-1 text-sm text-muted">
            Hozirgi rejim: {theme === "dark" ? "Qorong'i (Emerald Dark)" : "Yorug'"}
          </p>
        </div>
        <button type="button" onClick={toggleTheme} className="btn-ghost focusable">
          Rejimni almashtirish
        </button>
      </section>

      {!inMiniApp && (
      <section className="card p-4 sm:p-6">
        <h2 className="font-bold text-ink">Telegram&apos;ni ulash</h2>
        <p className="mt-1 text-sm text-muted">
          Natijalar va eslatmalarni Telegram orqali olish uchun hisobingizni bog&apos;lang.
        </p>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={linkTelegram}
            disabled={linking}
            className="btn-primary focusable"
          >
            {linking ? "Havola olinmoqda..." : "Bog'lash havolasini olish"}
          </button>
          {linkUrl && (
            <a href={linkUrl} target="_blank" rel="noreferrer" className="btn-ghost focusable">
              Telegram&apos;da ochish
            </a>
          )}
        </div>
        {error && (
          <p role="alert" className="mt-3 text-sm text-rose-300">
            {error}
          </p>
        )}
      </section>
      )}

      <section className="card flex flex-wrap items-center justify-between gap-3 p-4 sm:gap-4 sm:p-6">
        <div>
          <h2 className="font-bold text-ink">Sessiya</h2>
          <p className="mt-1 text-sm text-muted">Bu qurilmadan chiqish.</p>
        </div>
        <div className="flex gap-3">
          {(me.data?.role === "admin" || me.data?.role === "content_editor") && (
            <Link href="/admin" className="btn-ghost focusable">
              Admin panel
            </Link>
          )}
          {!inMiniApp && <button
            type="button"
            onClick={async () => {
              await logout();
              router.replace("/");
            }}
            className="btn focusable border border-rose-500/40 bg-rose-500/10 text-rose-300 hover:bg-rose-500/20"
          >
            Chiqish
          </button>}
        </div>
      </section>
    </div>
  );
}
