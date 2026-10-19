"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  api,
  ApiError,
  AttemptListItem,
  clearStudentToken,
  CurrentModuleOut,
  getStudentToken,
  logout,
  TestOut,
  UserOut,
} from "@/lib/studentApi";
import { initMiniApp } from "@/lib/telegram";

export default function StudentHomePage() {
  const router = useRouter();
  const [user, setUser] = useState<UserOut | null>(null);
  const [tests, setTests] = useState<TestOut[]>([]);
  const [attempts, setAttempts] = useState<AttemptListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [starting, setStarting] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const [me, testList, attemptList] = await Promise.all([
      api<UserOut>("/users/me"),
      api<TestOut[]>("/tests"),
      api<AttemptListItem[]>("/attempts"),
    ]);
    setUser(me);
    setTests(testList);
    setAttempts(attemptList);
  }, []);

  useEffect(() => {
    initMiniApp();
    if (!getStudentToken()) {
      router.replace("/app/login");
      return;
    }
    load()
      .catch((e: unknown) => {
        if (e instanceof ApiError && e.status === 401) {
          clearStudentToken();
          router.replace("/app/login");
          return;
        }
        setError(e instanceof ApiError ? e.message : "Yuklab bo'lmadi");
      })
      .finally(() => setLoading(false));
  }, [load, router]);

  async function startMock(testId: string) {
    setStarting(testId);
    setError(null);
    try {
      const state = await api<CurrentModuleOut>(`/tests/${testId}/attempts`, { method: "POST" });
      router.push(`/exam/${state.attempt.id}`);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Boshlab bo'lmadi");
      setStarting(null);
    }
  }

  if (loading) {
    return <p className="p-8 text-gray-500">Yuklanmoqda...</p>;
  }

  const unfinished = attempts.filter((a) => a.status !== "completed");
  const finished = attempts.filter((a) => a.status === "completed");

  return (
    <main className="mx-auto max-w-3xl p-6">
      <header className="mb-8 flex items-center justify-between">
        <div>
          <Link href="/" className="text-sm text-gray-500 hover:underline">
            UPscore
          </Link>
          <h1 className="text-2xl font-semibold">Salom, {user?.name ?? "talaba"}!</h1>
          <p className="text-sm text-gray-500">{user?.points ?? 0} ball</p>
        </div>
        <button
          onClick={async () => {
            await logout();
            router.replace("/app/login");
          }}
          className="text-sm text-gray-500 hover:text-red-600"
        >
          Chiqish
        </button>
      </header>

      {error && <p className="mb-4 rounded bg-red-50 px-3 py-2 text-red-700">{error}</p>}

      {unfinished.length > 0 && (
        <section className="mb-8">
          <h2 className="mb-3 font-medium">Tugallanmagan mock</h2>
          {unfinished.map((a) => (
            <div
              key={a.id}
              className="mb-2 flex items-center justify-between rounded-lg border border-amber-300 bg-amber-50 p-4"
            >
              <div>
                <div className="font-medium">{a.test_name}</div>
                <div className="text-sm text-gray-600">
                  {a.awaiting_break ? "Tanaffusda" : "Davom etmoqda"} ·{" "}
                  {new Date(a.started_at).toLocaleString("uz-UZ")}
                </div>
              </div>
              <button
                onClick={() => router.push(`/exam/${a.id}`)}
                className="rounded bg-brand px-4 py-2 text-sm text-white"
              >
                Davom ettirish
              </button>
            </div>
          ))}
        </section>
      )}

      <section className="mb-8">
        <h2 className="mb-3 font-medium">Mock testlar</h2>
        <div className="flex flex-col gap-3">
          {tests.map((t) => (
            <div
              key={t.id}
              className="flex items-center justify-between rounded-lg border border-gray-200 p-4"
            >
              <div>
                <div className="font-medium">{t.name}</div>
                <div className="text-sm text-gray-500">
                  2 soat 14 daqiqa + 10 daqiqa tanaffus ·{" "}
                  {t.price_type === "free" ? "Bepul" : "Pullik"}
                </div>
              </div>
              <button
                onClick={() => startMock(t.id)}
                disabled={starting === t.id}
                className="rounded bg-brand px-4 py-2 text-sm text-white disabled:opacity-50"
              >
                {starting === t.id ? "Boshlanmoqda..." : "Boshlash"}
              </button>
            </div>
          ))}
          {tests.length === 0 && (
            <p className="rounded-lg border border-dashed border-gray-300 p-6 text-center text-gray-400">
              Hozircha nashr qilingan test yo&apos;q.
            </p>
          )}
        </div>
      </section>

      {finished.length > 0 && (
        <section>
          <h2 className="mb-3 font-medium">Natijalaringiz</h2>
          <div className="flex flex-col gap-2">
            {finished.map((a) => (
              <Link
                key={a.id}
                href={`/result/${a.id}`}
                className="flex items-center justify-between rounded-lg border border-gray-200 p-4 hover:border-brand"
              >
                <div>
                  <div className="font-medium">{a.test_name}</div>
                  <div className="text-sm text-gray-500">
                    {a.finished_at ? new Date(a.finished_at).toLocaleDateString("uz-UZ") : ""}
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-xl font-semibold">
                    {(a.score_rw ?? 0) + (a.score_math ?? 0)}
                  </div>
                  <div className="text-xs text-gray-500">
                    R&amp;W {a.score_rw ?? "—"} · Math {a.score_math ?? "—"}
                  </div>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}
    </main>
  );
}
