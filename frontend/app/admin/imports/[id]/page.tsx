"use client";

import { useCallback, useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { adminFetch, AdminApiError } from "@/lib/adminApi";

interface Draft {
  id: string;
  order: number;
  raw_text: string;
  type: string;
  prompt: string;
  passage: string | null;
  options: Record<string, string>;
  answer: string;
  domain: string | null;
  difficulty: number | null;
  status: string;
  flagged: boolean;
  flag_reasons: string[];
  source: string;
}

interface ImportDetail {
  id: string;
  original_filename: string;
  status: string;
  drafts: Draft[];
}

export default function ImportReviewPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const importId = params.id;

  const [data, setData] = useState<ImportDetail | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [confirmedCount, setConfirmedCount] = useState<number | null>(null);

  const load = useCallback(async () => {
    setData(await adminFetch<ImportDetail>(`/admin/imports/${importId}`));
  }, [importId]);

  useEffect(() => {
    load().catch((e: unknown) => setLoadError(e instanceof AdminApiError ? e.message : "Xatolik"));
  }, [load]);

  async function reject(draftId: string) {
    setActionError(null);
    try {
      await adminFetch(`/admin/imports/${importId}/drafts/${draftId}/reject`, { method: "POST" });
      await load();
    } catch (e) {
      setActionError(e instanceof AdminApiError ? e.message : "Xatolik");
    }
  }

  async function save(draft: Draft) {
    setActionError(null);
    try {
      await adminFetch(`/admin/imports/${importId}/drafts/${draft.id}`, {
        method: "PATCH",
        body: JSON.stringify({
          type: draft.type,
          prompt: draft.prompt,
          passage: draft.passage,
          options: draft.options,
          answer: draft.answer,
          domain: draft.domain,
          difficulty: draft.difficulty,
        }),
      });
      await load();
    } catch (e) {
      setActionError(e instanceof AdminApiError ? e.message : "Xatolik");
    }
  }

  async function confirmAll() {
    setConfirming(true);
    setActionError(null);
    try {
      const res = await adminFetch<{ created_question_ids: string[] }>(
        `/admin/imports/${importId}/confirm`,
        { method: "POST" }
      );
      setConfirmedCount(res.created_question_ids.length);
      await load();
    } catch (e) {
      setActionError(e instanceof AdminApiError ? e.message : "Xatolik");
    } finally {
      setConfirming(false);
    }
  }

  if (loadError) return <p className="text-red-600">{loadError}</p>;
  if (!data) return <p className="text-gray-500">Yuklanmoqda...</p>;

  const pending = data.drafts.filter((d) => d.status === "draft");
  const canConfirm = data.status !== "confirmed" && pending.length > 0;

  return (
    <div>
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold">{data.original_filename}</h1>
          <p className="text-sm text-gray-500">
            {data.drafts.length} savol topildi, {pending.length} ta hali qaror kutmoqda.
          </p>
        </div>
        <div className="flex items-center gap-3">
          {data.status === "confirmed" && (
            <span className="rounded bg-green-100 px-3 py-1 text-sm text-green-700">
              Tasdiqlangan{confirmedCount !== null ? ` — ${confirmedCount} savol yozildi` : ""}
            </span>
          )}
          {canConfirm && (
            <button
              onClick={confirmAll}
              disabled={confirming}
              className="rounded bg-brand px-4 py-2 text-white disabled:opacity-50"
            >
              {confirming ? "Yozilmoqda..." : "Hammasini tasdiqlash"}
            </button>
          )}
          <button
            onClick={() => router.push("/admin/imports")}
            className="rounded border border-gray-300 px-3 py-2 text-sm"
          >
            Ro&apos;yxatga qaytish
          </button>
        </div>
      </div>

      {actionError && (
        <p className="mb-4 rounded border border-red-200 bg-red-50 px-3 py-2 text-red-600">
          {actionError}
        </p>
      )}

      <div className="flex flex-col gap-4">
        {data.drafts.map((draft) => (
          <DraftCard key={draft.id} draft={draft} onReject={reject} onSave={save} />
        ))}
      </div>
    </div>
  );
}

function DraftCard({
  draft,
  onReject,
  onSave,
}: {
  draft: Draft;
  onReject: (id: string) => Promise<void>;
  onSave: (draft: Draft) => Promise<void>;
}) {
  const [local, setLocal] = useState(draft);
  const isDecided = local.status !== "draft";

  return (
    <div
      className={`grid grid-cols-2 gap-4 rounded-lg border p-4 ${
        draft.flagged ? "border-yellow-400 bg-yellow-50" : "border-gray-200"
      } ${isDecided ? "opacity-60" : ""}`}
    >
      <div>
        <div className="mb-1 text-xs font-medium text-gray-500">Asl matn</div>
        <pre className="whitespace-pre-wrap rounded bg-gray-100 p-2 text-sm">{local.raw_text}</pre>
        {draft.flagged && (
          <p className="mt-2 text-sm text-yellow-700">⚠ {draft.flag_reasons.join("; ")}</p>
        )}
        <p className="mt-2 text-xs text-gray-400">
          Holat: {local.status} · manba: {local.source}
        </p>
      </div>

      <div className="flex flex-col gap-2">
        <div className="mb-1 text-xs font-medium text-gray-500">Talaba ko&apos;radigan ko&apos;rinish</div>
        <select
          value={local.type}
          onChange={(e) => setLocal({ ...local, type: e.target.value })}
          disabled={isDecided}
          className="rounded border border-gray-300 px-2 py-1 text-sm"
        >
          <option value="mcq">mcq</option>
          <option value="spr">spr</option>
        </select>
        <textarea
          value={local.prompt}
          onChange={(e) => setLocal({ ...local, prompt: e.target.value })}
          disabled={isDecided}
          rows={2}
          className="rounded border border-gray-300 px-2 py-1 text-sm"
        />
        {local.type === "mcq" && (
          <div className="grid grid-cols-2 gap-1">
            {["A", "B", "C", "D"].map((key) => (
              <input
                key={key}
                value={local.options[key] ?? ""}
                onChange={(e) =>
                  setLocal({ ...local, options: { ...local.options, [key]: e.target.value } })
                }
                disabled={isDecided}
                placeholder={key}
                className="rounded border border-gray-300 px-2 py-1 text-sm"
              />
            ))}
          </div>
        )}
        <input
          value={local.answer}
          onChange={(e) => setLocal({ ...local, answer: e.target.value })}
          disabled={isDecided}
          placeholder="Javob"
          className="rounded border border-gray-300 px-2 py-1 text-sm"
        />
        <div className="grid grid-cols-2 gap-1">
          <input
            value={local.domain ?? ""}
            onChange={(e) => setLocal({ ...local, domain: e.target.value })}
            disabled={isDecided}
            placeholder="Domen"
            className="rounded border border-gray-300 px-2 py-1 text-sm"
          />
          <input
            type="number"
            value={local.difficulty ?? ""}
            onChange={(e) =>
              setLocal({ ...local, difficulty: e.target.value ? Number(e.target.value) : null })
            }
            disabled={isDecided}
            placeholder="Qiyinlik"
            className="rounded border border-gray-300 px-2 py-1 text-sm"
          />
        </div>
        {!isDecided && (
          <div className="flex gap-2">
            <button
              onClick={() => onSave(local)}
              className="rounded bg-brand px-3 py-1 text-sm text-white"
            >
              Saqlash
            </button>
            <button
              onClick={() => onReject(draft.id)}
              className="rounded border border-red-300 px-3 py-1 text-sm text-red-600"
            >
              Rad etish
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
