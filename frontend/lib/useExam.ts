"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AnswerOut,
  api,
  CurrentModuleOut,
  Highlight,
  SubmitModuleOut,
} from "@/lib/studentApi";

export interface LocalAnswer {
  value: string | null;
  marked: boolean;
  eliminated: string[];
  highlights: Highlight[];
}

const EMPTY: LocalAnswer = { value: null, marked: false, eliminated: [], highlights: [] };

function toLocal(answers: AnswerOut[]): Record<string, LocalAnswer> {
  const map: Record<string, LocalAnswer> = {};
  for (const a of answers) {
    map[a.question_id] = {
      value: a.value,
      marked: a.marked,
      eliminated: a.eliminated_options ?? [],
      highlights: a.highlights ?? [],
    };
  }
  return map;
}

/**
 * Owns everything the exam screen needs: the loaded module, local answer
 * state, the autosave queue, and per-question time accounting.
 *
 * Autosave follows the tech spec: every answer/mark/eliminate goes to the
 * server immediately; failed writes stay queued and are retried, so a
 * dropped connection doesn't lose work.
 */
export function useExam(attemptId: string) {
  const [data, setData] = useState<CurrentModuleOut | null>(null);
  const [answers, setAnswers] = useState<Record<string, LocalAnswer>>({});
  const [index, setIndex] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [offline, setOffline] = useState(false);

  // question id -> ms accumulated but not yet flushed to the server
  const pendingTime = useRef<Record<string, number>>({});
  const enteredAt = useRef<number>(Date.now());
  const queue = useRef<Set<string>>(new Set());
  const inFlight = useRef<Set<string>>(new Set());
  const dirty = useRef<Set<string>>(new Set());
  const answersRef = useRef(answers);
  answersRef.current = answers;
  const dataRef = useRef(data);
  dataRef.current = data;

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const current = await api<CurrentModuleOut>(`/attempts/${attemptId}/current`);
      setData(current);
      setAnswers(toLocal(current.answers));
      setIndex(0);
      enteredAt.current = Date.now();
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Yuklab bo'lmadi");
    } finally {
      setLoading(false);
    }
  }, [attemptId]);

  useEffect(() => {
    load();
  }, [load]);

  const questions = useMemo(() => data?.questions ?? [], [data]);
  const current = questions[index];

  const flush = useCallback(async (questionId: string) => {
    const session = dataRef.current?.module_session.id;
    if (!session) return;

    // One write in flight per question. A second interaction while the first
    // is still saving just marks the question dirty — the in-flight call
    // re-runs afterwards and sends the latest state, so rapid taps collapse
    // into one or two writes instead of racing each other.
    if (inFlight.current.has(questionId)) {
      dirty.current.add(questionId);
      return;
    }
    inFlight.current.add(questionId);

    const local = answersRef.current[questionId] ?? EMPTY;
    const delta = pendingTime.current[questionId] ?? 0;
    pendingTime.current[questionId] = 0;

    setSaving(true);
    try {
      await api(`/module-sessions/${session}/answers`, {
        method: "PUT",
        body: JSON.stringify({
          question_id: questionId,
          value: local.value,
          marked: local.marked,
          eliminated_options: local.eliminated,
          highlights: local.highlights,
          time_spent_delta_ms: Math.round(delta),
        }),
      });
      queue.current.delete(questionId);
      setOffline(false);
    } catch {
      // keep it queued and give the time back so nothing is lost
      queue.current.add(questionId);
      pendingTime.current[questionId] = (pendingTime.current[questionId] ?? 0) + delta;
      setOffline(true);
    } finally {
      setSaving(false);
      inFlight.current.delete(questionId);
      if (dirty.current.delete(questionId)) {
        void flushRef.current(questionId);
      }
    }
  }, []);

  // `flush` re-enters itself for coalesced writes; a ref avoids the circular
  // dependency that a direct self-reference would create.
  const flushRef = useRef(flush);
  flushRef.current = flush;

  // Retry anything the server rejected/dropped, every 10s.
  useEffect(() => {
    const id = window.setInterval(() => {
      queue.current.forEach((questionId) => void flush(questionId));
    }, 10_000);
    return () => window.clearInterval(id);
  }, [flush]);

  const accumulateTime = useCallback((questionId: string | undefined) => {
    if (!questionId) return;
    const now = Date.now();
    const spent = now - enteredAt.current;
    enteredAt.current = now;
    if (spent > 0 && spent < 60 * 60 * 1000) {
      pendingTime.current[questionId] = (pendingTime.current[questionId] ?? 0) + spent;
    }
  }, []);

  // Tech spec: the per-question clock stops when the app goes to the
  // background, and resumes when it comes back.
  useEffect(() => {
    function onVisibility() {
      if (document.hidden) {
        accumulateTime(dataRef.current?.questions[index]?.id);
      } else {
        enteredAt.current = Date.now();
      }
    }
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, [accumulateTime, index]);

  const update = useCallback(
    (questionId: string, patch: Partial<LocalAnswer>) => {
      setAnswers((prev) => ({
        ...prev,
        [questionId]: { ...(prev[questionId] ?? EMPTY), ...patch },
      }));
      // state updates are async; flush on the next tick with fresh refs
      window.setTimeout(() => void flush(questionId), 0);
    },
    [flush]
  );

  const goTo = useCallback(
    (nextIndex: number) => {
      const target = Math.max(0, Math.min(questions.length - 1, nextIndex));
      if (target === index) return;
      const leaving = questions[index];
      accumulateTime(leaving?.id);
      if (leaving) void flush(leaving.id);
      setIndex(target);
      enteredAt.current = Date.now();
    },
    [accumulateTime, flush, index, questions]
  );

  const submitModule = useCallback(async (): Promise<SubmitModuleOut> => {
    const session = dataRef.current?.module_session.id;
    if (!session) throw new Error("Modul sessiyasi yo'q");
    accumulateTime(questions[index]?.id);
    await flush(questions[index]?.id ?? "");
    return api<SubmitModuleOut>(`/module-sessions/${session}/submit`, { method: "POST" });
  }, [accumulateTime, flush, index, questions]);

  const stats = useMemo(() => {
    const answered = questions.filter((q) => answers[q.id]?.value).length;
    const marked = questions.filter((q) => answers[q.id]?.marked).length;
    return { answered, marked, total: questions.length };
  }, [answers, questions]);

  return {
    data,
    questions,
    current,
    index,
    answers,
    answer: current ? answers[current.id] ?? EMPTY : EMPTY,
    loading,
    error,
    saving,
    offline,
    stats,
    goTo,
    update,
    submitModule,
    reload: load,
  };
}
