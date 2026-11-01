"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { api, ApiError, type UserOut } from "@/lib/studentApi";
import type { ExamCard } from "@/types/catalog";

/**
 * The backend has no per-user subscription state yet, so nobody counts as
 * subscribed: a paid test is locked for everyone and leads to /app/premium.
 * When subscriptions are added, this is the single place to change.
 */
export function canStartExam(exam: Pick<ExamCard, "price_type">, _user: UserOut | null): boolean {
  return exam.price_type === "free";
}

/** Creates an attempt and opens the exam; tracks which card is busy and the error. */
export function useStartExam() {
  const router = useRouter();
  const [starting, setStarting] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function start(examId: string) {
    setStarting(examId);
    setError(null);
    try {
      const state = await api<{ attempt: { id: string } }>(`/tests/${examId}/attempts`, {
        method: "POST",
      });
      router.push(`/exam/${state.attempt.id}`);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Testni boshlab bo'lmadi");
      setStarting(null);
    }
  }

  return { start, starting, error };
}
