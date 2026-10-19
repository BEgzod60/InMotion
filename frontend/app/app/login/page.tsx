"use client";

import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { api, setStudentToken } from "@/lib/studentApi";
import { initMiniApp, isMiniApp } from "@/lib/telegram";
import { getWebApp } from "@/lib/telegram";

export default function StudentLoginPage() {
  const router = useRouter();
  const [telegramId, setTelegramId] = useState("demo-student");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  // Inside Telegram the login is automatic: initData is signature-checked
  // server-side (tech spec), no form needed.
  useEffect(() => {
    initMiniApp();
    if (!isMiniApp()) return;
    const initData = getWebApp()?.initData;
    if (!initData) return;

    setLoading(true);
    api<{ access_token: string }>("/auth/telegram", {
      method: "POST",
      body: JSON.stringify({ init_data: initData }),
    })
      .then((res) => {
        setStudentToken(res.access_token);
        router.replace("/app");
      })
      .catch(() => setError("Telegram orqali kirish amalga oshmadi"))
      .finally(() => setLoading(false));
  }, [router]);

  async function devLogin(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await api<{ access_token: string }>(
        `/auth/dev-login?telegram_id=${encodeURIComponent(telegramId)}`,
        { method: "POST" }
      );
      setStudentToken(res.access_token);
      router.replace("/app");
    } catch {
      setError("Kirish muvaffaqiyatsiz — backend ishlayaptimi?");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-sm flex-col justify-center gap-6 p-6">
      <div>
        <Link href="/" className="text-sm text-gray-500 hover:underline">
          ← Bosh sahifa
        </Link>
        <h1 className="mt-3 text-2xl font-semibold">UPscore&apos;ga kirish</h1>
        <p className="mt-1 text-sm text-gray-600">
          Asosiy yo&apos;l — Telegram orqali. Ilovani{" "}
          <a
            href="https://t.me/prepfitbot"
            className="text-brand underline"
            target="_blank"
            rel="noreferrer"
          >
            @prepfitbot
          </a>{" "}
          ichida ochsangiz, kirish avtomatik bo&apos;ladi.
        </p>
      </div>

      <form onSubmit={devLogin} className="flex flex-col gap-3 rounded-lg border border-gray-200 p-4">
        <div className="text-xs font-medium uppercase tracking-wide text-gray-400">
          Dev kirish
        </div>
        <label className="text-sm font-medium" htmlFor="tg">
          Telegram ID
        </label>
        <input
          id="tg"
          value={telegramId}
          onChange={(e) => setTelegramId(e.target.value)}
          className="rounded border border-gray-300 px-3 py-2"
          placeholder="demo-student"
        />
        <button
          type="submit"
          disabled={loading}
          className="rounded bg-brand px-3 py-2 text-white disabled:opacity-50"
        >
          {loading ? "Kirilmoqda..." : "Kirish"}
        </button>
        {error && <p className="text-sm text-red-600">{error}</p>}
        <p className="text-xs text-gray-400">
          Demo akkaunt: <code>demo-student</code>
        </p>
      </form>
    </main>
  );
}
