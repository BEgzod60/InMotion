"use client";

import { useLanguage } from "@/components/providers/LanguageProvider";
import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useIsMiniApp } from "@/lib/hooks/useIsMiniApp";
import { PageHeader } from "@/components/ui/PageHeader";
import { Skeleton } from "@/components/ui/Skeleton";
import { useAsync } from "@/lib/hooks/useAsync";
import { useTheme } from "@/lib/hooks/useTheme";
import { api, ApiError, logout, type UserOut } from "@/lib/studentApi";

export default function SettingsPage() {
  const { t } = useLanguage();
  const inMiniApp = useIsMiniApp();
  const router = useRouter();
  const me = useAsync(() => api<UserOut>("/users/me"), []);
  const [theme, toggleTheme] = useTheme();
  const [linking, setLinking] = useState(false);
  const [linkUrl, setLinkUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [dataMsg, setDataMsg] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [typed, setTyped] = useState("");
  const [deleting, setDeleting] = useState(false);

  async function exportData() {
    setDataMsg(null);
    try {
      const data = await api<unknown>("/users/me/export");
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "inmotion-my-data.json";
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      setDataMsg(t("set.exportFail"));
    }
  }

  async function deleteAccount() {
    setDeleting(true);
    setDataMsg(null);
    try {
      await api<void>("/users/me", { method: "DELETE", body: JSON.stringify({ confirm: "DELETE" }) });
      router.replace("/");
    } catch (e) {
      setDataMsg(e instanceof ApiError && e.status === 409 ? t("set.deleteOwner") : t("set.deleteFail"));
      setDeleting(false);
    }
  }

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
      <PageHeader icon="Settings" title={t("set.title")} description={t("set.desc")} />

      <section className="card p-4 sm:p-6">
        <h2 className="font-bold text-ink">{t("set.account")}</h2>
        {me.loading ? (
          <Skeleton className="mt-4 h-20 w-full" />
        ) : (
          <dl className="mt-4 grid gap-3 sm:grid-cols-2">
            <div>
              <dt className="text-xs text-muted">{t("set.name")}</dt>
              <dd className="text-sm font-medium text-ink">{me.data?.name ?? "—"}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted">Email</dt>
              <dd className="text-sm font-medium text-ink">{me.data?.email ?? "—"}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted">{t("set.phone")}</dt>
              <dd className="text-sm font-medium text-ink">{me.data?.phone ?? "—"}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted">{t("set.points")}</dt>
              <dd className="text-sm font-medium text-ink">{me.data?.points ?? 0}</dd>
            </div>
          </dl>
        )}
      </section>

      <section className="card flex flex-wrap items-center justify-between gap-3 p-4 sm:gap-4 sm:p-6">
        <div>
          <h2 className="font-bold text-ink">{t("edu.gd.title")}</h2>
          <p className="mt-1 text-sm text-muted">{t("edu.gd.sub")}</p>
        </div>
        <Link href="/app/guardians" className="btn-ghost focusable">{t("edu.gd.title")}</Link>
      </section>

      <section className="card flex flex-wrap items-center justify-between gap-3 p-4 sm:gap-4 sm:p-6">
        <div>
          <h2 className="font-bold text-ink">{t("set.appearance")}</h2>
          <p className="mt-1 text-sm text-muted">
            {t("set.currentTheme", { mode: theme === "dark" ? t("set.dark") : t("set.light") })}
          </p>
        </div>
        <button type="button" onClick={toggleTheme} className="btn-ghost focusable">
          {t("set.toggle")}
        </button>
      </section>

      {!inMiniApp && (
      <section className="card p-4 sm:p-6">
        <h2 className="font-bold text-ink">{t("set.tg")}</h2>
        <p className="mt-1 text-sm text-muted">
          {t("set.tgHint")}
        </p>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={linkTelegram}
            disabled={linking}
            className="btn-primary focusable"
          >
            {linking ? t("set.tgGetting") : t("set.tgGet")}
          </button>
          {linkUrl && (
            <a href={linkUrl} target="_blank" rel="noreferrer" className="btn-ghost focusable">
              {t("set.tgOpen")}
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

      <section className="card p-4 sm:p-6">
        <h2 className="font-bold text-ink">{t("set.data")}</h2>
        <p className="mt-1 text-sm text-muted">{t("set.dataHint")}</p>
        <div className="mt-4 flex flex-wrap gap-3">
          <button type="button" onClick={exportData} className="btn-ghost focusable">
            {t("set.export")}
          </button>
          {!confirming && (
            <button
              type="button"
              onClick={() => setConfirming(true)}
              className="btn focusable border border-rose-500/40 bg-rose-500/10 text-rose-300 hover:bg-rose-500/20"
            >
              {t("set.delete")}
            </button>
          )}
        </div>
        {confirming && (
          <div className="mt-4 rounded-xl border border-rose-500/40 bg-rose-500/5 p-4">
            <p className="text-sm text-rose-200">{t("set.deleteHint")}</p>
            <label className="mt-3 block text-xs text-muted" htmlFor="delete-confirm">
              {t("set.deleteType")}
            </label>
            <input
              id="delete-confirm"
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              autoComplete="off"
              className="mt-1 w-full max-w-xs rounded-lg border border-line bg-transparent px-3 py-2 text-sm text-ink focusable"
            />
            <div className="mt-3 flex flex-wrap gap-3">
              <button
                type="button"
                onClick={deleteAccount}
                disabled={typed !== "DELETE" || deleting}
                className="btn focusable border border-rose-500/40 bg-rose-500/10 text-rose-300 hover:bg-rose-500/20 disabled:opacity-50"
              >
                {t("set.deleteConfirm")}
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirming(false);
                  setTyped("");
                }}
                className="btn-ghost focusable"
              >
                {t("set.deleteCancel")}
              </button>
            </div>
          </div>
        )}
        {dataMsg && (
          <p role="alert" className="mt-3 text-sm text-rose-300">
            {dataMsg}
          </p>
        )}
      </section>

      <section className="card flex flex-wrap items-center justify-between gap-3 p-4 sm:gap-4 sm:p-6">
        <div>
          <h2 className="font-bold text-ink">{t("set.session")}</h2>
          <p className="mt-1 text-sm text-muted">{t("set.signOutHint")}</p>
        </div>
        <div className="flex gap-3">
          {(me.data?.role === "admin" || me.data?.role === "content_editor") && (
            <Link href="/admin" className="btn-ghost focusable">
              {t("user.admin")}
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
            {t("set.signOut")}
          </button>}
        </div>
      </section>
    </div>
  );
}
