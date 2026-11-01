"use client";

import { LoadingScreen } from "@/components/ui/LoadingScreen";
import { useCallback, useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { Wand2 } from "lucide-react";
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

  if (loadError) return <p className="text-rose-500">{loadError}</p>;
  if (!data) return <LoadingScreen fullscreen={false} />;

  const pending = data.drafts.filter((d) => d.status === "draft");
  const canConfirm = data.status !== "confirmed" && pending.length > 0;

  return (
    <div>
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-extrabold text-ink">{data.original_filename}</h1>
          <p className="text-sm text-muted">
            {data.drafts.length} savol topildi, {pending.length} ta hali qaror kutmoqda.
          </p>
        </div>
        <div className="flex items-center gap-3">
          {data.status === "confirmed" && (
            <span className="tint-green rounded-full px-3 py-1 text-sm font-semibold">
              Tasdiqlangan{confirmedCount !== null ? ` — ${confirmedCount} savol yozildi` : ""}
            </span>
          )}
          {canConfirm && (
            <button
              onClick={confirmAll}
              disabled={confirming}
              className="btn-primary focusable"
            >
              {confirming ? "Yozilmoqda..." : "Hammasini tasdiqlash"}
            </button>
          )}
          <button
            onClick={() => router.push("/admin/imports")}
            className="btn-ghost focusable"
          >
            Ro&apos;yxatga qaytish
          </button>
        </div>
      </div>

      {actionError && (
        <p className="mb-4 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-rose-500">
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
  const [aiBusy, setAiBusy] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);

  // Fills the card with an AI-polished version; nothing is saved until "Saqlash".
  async function improve() {
    setAiBusy(true);
    setAiError(null);
    try {
      const res = await adminFetch<{
        prompt: string;
        options: Record<string, string>;
        answer: string;
        domain: string | null;
      }>("/admin/questions/ai-improve", {
        method: "POST",
        body: JSON.stringify({
          mode: "improve",
          type: local.type,
          passage: local.passage,
          prompt: local.prompt,
          options: local.options,
          answer: local.answer,
          domain: local.domain,
        }),
      });
      setLocal((l) => ({
        ...l,
        prompt: res.prompt,
        options: l.type === "mcq" ? { ...l.options, ...res.options } : l.options,
        answer: res.answer || l.answer,
        domain: res.domain ?? l.domain,
      }));
    } catch (e) {
      setAiError(e instanceof AdminApiError ? e.message : "AI hozir ishlamayapti");
    } finally {
      setAiBusy(false);
    }
  }

  return (
    <div
      className={`card grid gap-5 p-5 md:grid-cols-2 ${
        draft.flagged ? "!border-amber-400/70 bg-amber-400/10" : ""
      } ${isDecided ? "opacity-60" : ""}`}
    >
      <div>
        <div className="mb-1 text-xs font-medium text-muted">Asl matn</div>
        <pre className="whitespace-pre-wrap rounded-xl bg-card-hover p-3 text-sm text-ink">{local.raw_text}</pre>
        {draft.flagged && (
          <p className="mt-2 text-sm text-amber-500">⚠ {draft.flag_reasons.join("; ")}</p>
        )}
        <p className="mt-2 text-xs text-muted">
          Holat: {local.status} · manba: {local.source}
        </p>
      </div>

      <div className="flex flex-col gap-2">
        <div className="mb-1 text-xs font-medium text-muted">Talaba ko&apos;radigan ko&apos;rinish</div>
        <select
          value={local.type}
          onChange={(e) => setLocal({ ...local, type: e.target.value })}
          disabled={isDecided}
          className="focusable h-10 w-full rounded-xl border border-line bg-card px-3 text-sm text-ink shadow-sm transition-all duration-200 placeholder:text-muted hover:border-primary/50 focus:border-primary focus:shadow-[0_0_0_3px_rgb(var(--primary)/0.18)] disabled:opacity-50"
        >
          <option value="mcq">mcq</option>
          <option value="spr">spr</option>
        </select>
        <textarea
          value={local.prompt}
          onChange={(e) => setLocal({ ...local, prompt: e.target.value })}
          disabled={isDecided}
          rows={3}
          className="focusable py-2 w-full rounded-xl border border-line bg-card px-3 text-sm text-ink shadow-sm transition-all duration-200 placeholder:text-muted hover:border-primary/50 focus:border-primary focus:shadow-[0_0_0_3px_rgb(var(--primary)/0.18)] disabled:opacity-50"
        />
        {local.type === "mcq" && (
          <div className="grid grid-cols-2 gap-2">
            {["A", "B", "C", "D"].map((key) => (
              <input
                key={key}
                value={local.options[key] ?? ""}
                onChange={(e) =>
                  setLocal({ ...local, options: { ...local.options, [key]: e.target.value } })
                }
                disabled={isDecided}
                placeholder={key}
                className="focusable h-10 w-full rounded-xl border border-line bg-card px-3 text-sm text-ink shadow-sm transition-all duration-200 placeholder:text-muted hover:border-primary/50 focus:border-primary focus:shadow-[0_0_0_3px_rgb(var(--primary)/0.18)] disabled:opacity-50"
              />
            ))}
          </div>
        )}
        <input
          value={local.answer}
          onChange={(e) => setLocal({ ...local, answer: e.target.value })}
          disabled={isDecided}
          placeholder="Javob"
          className="focusable h-10 w-full rounded-xl border border-line bg-card px-3 text-sm text-ink shadow-sm transition-all duration-200 placeholder:text-muted hover:border-primary/50 focus:border-primary focus:shadow-[0_0_0_3px_rgb(var(--primary)/0.18)] disabled:opacity-50"
        />
        <div className="grid grid-cols-2 gap-2">
          <input
            value={local.domain ?? ""}
            onChange={(e) => setLocal({ ...local, domain: e.target.value })}
            disabled={isDecided}
            placeholder="Domen"
            className="focusable h-10 w-full rounded-xl border border-line bg-card px-3 text-sm text-ink shadow-sm transition-all duration-200 placeholder:text-muted hover:border-primary/50 focus:border-primary focus:shadow-[0_0_0_3px_rgb(var(--primary)/0.18)] disabled:opacity-50"
          />
          <input
            type="number"
            value={local.difficulty ?? ""}
            onChange={(e) =>
              setLocal({ ...local, difficulty: e.target.value ? Number(e.target.value) : null })
            }
            disabled={isDecided}
            placeholder="Qiyinlik"
            className="focusable h-10 w-full rounded-xl border border-line bg-card px-3 text-sm text-ink shadow-sm transition-all duration-200 placeholder:text-muted hover:border-primary/50 focus:border-primary focus:shadow-[0_0_0_3px_rgb(var(--primary)/0.18)] disabled:opacity-50"
          />
        </div>
        {aiError && <p className="text-sm text-rose-500">{aiError}</p>}
        {!isDecided && (
          <div className="flex flex-wrap gap-2">
            <button onClick={improve} disabled={aiBusy} className="btn-ghost focusable h-9 gap-1.5 px-4">
              <Wand2 className="h-4 w-4" aria-hidden />
              {aiBusy ? "Yaxshilanmoqda…" : "AI bilan yaxshilash"}
            </button>
            <button
              onClick={() => onSave(local)}
              className="btn-primary focusable h-9 px-4"
            >
              Saqlash
            </button>
            <button
              onClick={() => onReject(draft.id)}
              className="btn focusable h-9 border border-rose-500/40 bg-rose-500/10 px-4 text-rose-500 hover:bg-rose-500/20"
            >
              Rad etish
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
