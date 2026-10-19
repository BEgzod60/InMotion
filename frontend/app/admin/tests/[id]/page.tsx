"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { adminFetch, AdminApiError } from "@/lib/adminApi";

interface TestDetail {
  id: string;
  name: string;
  status: string;
  price_type: string;
}

interface ModuleRow {
  id: string;
  section: string;
  stage: number;
  difficulty: string;
  duration_seconds: number;
}

interface QuestionRow {
  id: string;
  order: number;
  type: string;
  prompt: string;
  answer: string;
  correct_rate: number | null;
  attempts_count: number;
}

const STATUS_NEXT: Record<string, string | null> = {
  draft: "review",
  review: "published",
  published: null,
};

export default function TestDetailPage() {
  const params = useParams<{ id: string }>();
  const testId = params.id;

  const [test, setTest] = useState<TestDetail | null>(null);
  const [modules, setModules] = useState<ModuleRow[]>([]);
  const [questionsByModule, setQuestionsByModule] = useState<Record<string, QuestionRow[]>>({});
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const [t, mods] = await Promise.all([
      adminFetch<TestDetail>(`/admin/tests/${testId}`),
      adminFetch<ModuleRow[]>(`/admin/tests/${testId}/modules`),
    ]);
    setTest(t);
    setModules(mods);

    const entries = await Promise.all(
      mods.map(
        async (m) =>
          [m.id, await adminFetch<QuestionRow[]>(`/admin/modules/${m.id}/questions`)] as const
      )
    );
    setQuestionsByModule(Object.fromEntries(entries));
  }, [testId]);

  useEffect(() => {
    load().catch((e: unknown) =>
      setError(e instanceof AdminApiError ? e.message : "Noma'lum xatolik")
    );
  }, [load]);

  async function addModule(section: string, stage: number, difficulty: string, duration: number) {
    try {
      await adminFetch(`/admin/tests/${testId}/modules`, {
        method: "POST",
        body: JSON.stringify({ section, stage, difficulty, duration_seconds: duration }),
      });
      await load();
    } catch (e) {
      setError(e instanceof AdminApiError ? e.message : "Noma'lum xatolik");
    }
  }

  async function transition() {
    if (!test) return;
    const next = STATUS_NEXT[test.status];
    if (!next) return;
    try {
      await adminFetch(`/admin/tests/${testId}`, {
        method: "PATCH",
        body: JSON.stringify({ status: next }),
      });
      await load();
    } catch (e) {
      setError(e instanceof AdminApiError ? e.message : "Noma'lum xatolik");
    }
  }

  async function duplicate() {
    try {
      const copy = await adminFetch<TestDetail>(`/admin/tests/${testId}/duplicate`, {
        method: "POST",
      });
      window.location.href = `/admin/tests/${copy.id}`;
    } catch (e) {
      setError(e instanceof AdminApiError ? e.message : "Noma'lum xatolik");
    }
  }

  if (error) return <p className="text-red-600">{error}</p>;
  if (!test) return <p className="text-gray-500">Yuklanmoqda...</p>;

  const next = STATUS_NEXT[test.status];
  const editable = test.status !== "published";

  return (
    <div>
      <div className="mb-6 flex items-center justify-between">
        <h1 className="text-2xl font-semibold">{test.name}</h1>
        <div className="flex items-center gap-2">
          <span className="rounded bg-gray-100 px-2 py-1 text-sm">{test.status}</span>
          {next && (
            <button onClick={transition} className="rounded bg-brand px-3 py-1 text-sm text-white">
              &quot;{next}&quot;ga o&apos;tkazish
            </button>
          )}
          {test.status === "published" && (
            <button onClick={duplicate} className="rounded border px-3 py-1 text-sm">
              Nusxa olish
            </button>
          )}
        </div>
      </div>

      {editable && <AddModuleForm onAdd={addModule} />}

      <div className="mt-6 flex flex-col gap-6">
        {modules.map((m) => (
          <ModuleCard
            key={m.id}
            module={m}
            questions={questionsByModule[m.id] ?? []}
            editable={editable}
            onChanged={load}
          />
        ))}
        {modules.length === 0 && (
          <p className="text-gray-400">Hali modul qo&apos;shilmagan.</p>
        )}
      </div>
    </div>
  );
}

function AddModuleForm({
  onAdd,
}: {
  onAdd: (section: string, stage: number, difficulty: string, duration: number) => Promise<void>;
}) {
  const [section, setSection] = useState("rw");
  const [stage, setStage] = useState(1);
  const [difficulty, setDifficulty] = useState("base");
  const [duration, setDuration] = useState(1920);

  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        await onAdd(section, stage, difficulty, duration);
      }}
      className="flex flex-wrap items-end gap-3 rounded-lg border border-gray-200 p-4"
    >
      <div>
        <label className="block text-xs text-gray-500">Bo&apos;lim</label>
        <select
          value={section}
          onChange={(e) => setSection(e.target.value)}
          className="rounded border border-gray-300 px-2 py-1"
        >
          <option value="rw">R&amp;W</option>
          <option value="math">Math</option>
        </select>
      </div>
      <div>
        <label className="block text-xs text-gray-500">Bosqich</label>
        <select
          value={stage}
          onChange={(e) => setStage(Number(e.target.value))}
          className="rounded border border-gray-300 px-2 py-1"
        >
          <option value={1}>1</option>
          <option value={2}>2</option>
        </select>
      </div>
      <div>
        <label className="block text-xs text-gray-500">Qiyinlik</label>
        <select
          value={difficulty}
          onChange={(e) => setDifficulty(e.target.value)}
          className="rounded border border-gray-300 px-2 py-1"
        >
          <option value="base">base</option>
          <option value="easy">easy</option>
          <option value="hard">hard</option>
        </select>
      </div>
      <div>
        <label className="block text-xs text-gray-500">Vaqt (soniya)</label>
        <input
          type="number"
          value={duration}
          onChange={(e) => setDuration(Number(e.target.value))}
          className="w-28 rounded border border-gray-300 px-2 py-1"
        />
      </div>
      <button className="rounded bg-brand px-3 py-1.5 text-white">Modul qo&apos;shish</button>
    </form>
  );
}

function ModuleCard({
  module,
  questions,
  editable,
  onChanged,
}: {
  module: ModuleRow;
  questions: QuestionRow[];
  editable: boolean;
  onChanged: () => Promise<void>;
}) {
  const [prompt, setPrompt] = useState("");
  const [answer, setAnswer] = useState("A");
  const [optionsText, setOptionsText] = useState("A:,B:,C:,D:");

  async function addQuestion(e: FormEvent) {
    e.preventDefault();
    if (!prompt.trim()) return;
    const options: Record<string, string> = {};
    optionsText.split(",").forEach((pair) => {
      const [key, ...rest] = pair.split(":");
      if (key) options[key.trim()] = rest.join(":").trim();
    });
    await adminFetch(`/admin/modules/${module.id}/questions`, {
      method: "POST",
      body: JSON.stringify({ order: questions.length + 1, type: "mcq", prompt, options, answer }),
    });
    setPrompt("");
    await onChanged();
  }

  return (
    <div className="rounded-lg border border-gray-200 p-4">
      <div className="mb-2 font-medium">
        {module.section.toUpperCase()} — {module.stage}-bosqich ({module.difficulty}),{" "}
        {Math.round(module.duration_seconds / 60)} daq
      </div>
      <table className="mb-3 w-full text-sm">
        <thead>
          <tr className="text-left text-gray-500">
            <th>#</th>
            <th>Savol</th>
            <th>Javob</th>
            <th>To&apos;g&apos;ri %</th>
            <th>Urinishlar</th>
          </tr>
        </thead>
        <tbody>
          {questions.map((q) => (
            <tr key={q.id} className="border-t">
              <td>{q.order}</td>
              <td className="py-1">{q.prompt}</td>
              <td>{q.answer}</td>
              <td>{q.correct_rate !== null ? `${Math.round(q.correct_rate * 100)}%` : "—"}</td>
              <td>{q.attempts_count}</td>
            </tr>
          ))}
          {questions.length === 0 && (
            <tr>
              <td colSpan={5} className="py-2 text-center text-gray-400">
                Hali savol yo&apos;q
              </td>
            </tr>
          )}
        </tbody>
      </table>
      {editable && (
        <form onSubmit={addQuestion} className="flex flex-wrap items-end gap-2">
          <input
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder="Savol matni"
            className="min-w-[200px] flex-1 rounded border border-gray-300 px-2 py-1"
          />
          <input
            value={optionsText}
            onChange={(e) => setOptionsText(e.target.value)}
            placeholder="A:..,B:..,C:..,D:.."
            className="min-w-[200px] flex-1 rounded border border-gray-300 px-2 py-1"
          />
          <select
            value={answer}
            onChange={(e) => setAnswer(e.target.value)}
            className="rounded border border-gray-300 px-2 py-1"
          >
            {["A", "B", "C", "D"].map((o) => (
              <option key={o} value={o}>
                {o}
              </option>
            ))}
          </select>
          <button className="rounded bg-brand px-3 py-1.5 text-sm text-white">
            Savol qo&apos;shish
          </button>
        </form>
      )}
    </div>
  );
}
