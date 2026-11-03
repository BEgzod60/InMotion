"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { api, ApiError, type UserOut } from "@/lib/studentApi";
import type { ExamCard } from "@/types/catalog";

/**
 * Free tests are open to everyone; a paid test needs an active subscription
 * (`UserOut.plan`, filled by /users/me). The server enforces the same rule,
 * so this only decides whether the card shows a lock or a start button.
 */
export function canStartExam(exam: Pick<ExamCard, "price_type">, user: UserOut | null): boolean {
  return exam.price_type === "free" || Boolean(user?.plan);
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
