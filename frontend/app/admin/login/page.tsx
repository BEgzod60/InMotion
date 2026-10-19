"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { setToken } from "@/lib/adminApi";

export default function AdminLoginPage() {
  const [telegramId, setTelegramId] = useState("admin-dev");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const router = useRouter();

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch(
        `/api/v1/auth/dev-login?telegram_id=${encodeURIComponent(telegramId)}`,
        { method: "POST" }
      );
      if (!res.ok) {
        throw new Error("Kirish muvaffaqiyatsiz — backend ishlayaptimi?");
      }
      const data = await res.json();
      if (!["admin", "content_editor"].includes(data.user.role)) {
        setError(`Bu akkaunt admin panelga kira olmaydi (rol: ${data.user.role}).`);
        return;
      }
      setToken(data.access_token);
      router.push("/admin");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Noma'lum xatolik");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-sm flex-col justify-center gap-6 p-6">
      <div>
        <h1 className="text-2xl font-semibold">UPscore Admin</h1>
        <p className="mt-1 text-sm text-gray-500">
          Dev-only kirish: backend&apos;da{" "}
          <code className="rounded bg-gray-100 px-1">ENVIRONMENT=prod</code> bo&apos;lmasa
          ishlaydi. Production&apos;da bu sahifa Telegram orqali autentifikatsiyaga
          almashtiriladi (texnik topshiriq: &quot;kirish Telegram orqali va rollar bilan&quot;).
        </p>
      </div>
      <form onSubmit={handleSubmit} className="flex flex-col gap-3">
        <label className="text-sm font-medium" htmlFor="telegram_id">
          Telegram ID (dev)
        </label>
        <input
          id="telegram_id"
          value={telegramId}
          onChange={(e) => setTelegramId(e.target.value)}
          className="rounded border border-gray-300 px-3 py-2"
          placeholder="admin-dev"
        />
        <button
          type="submit"
          disabled={loading}
          className="rounded bg-brand px-3 py-2 text-white disabled:opacity-50"
        >
          {loading ? "Kirilmoqda..." : "Kirish"}
        </button>
        {error && <p className="text-sm text-red-600">{error}</p>}
      </form>
      <p className="text-xs text-gray-400">
        Seed skript <code>admin-dev</code> va <code>editor-dev</code> ID&apos;larini
        avtomatik yaratadi — <code>python -m scripts.seed</code>.
      </p>
    </main>
  );
}
