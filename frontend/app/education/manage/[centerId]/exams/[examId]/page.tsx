"use client";

import { useEffect } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, CheckCircle2, Hourglass, PlayCircle } from "lucide-react";
import { useConfirm, useToast } from "@/components/admin/AdminProviders";
import { Ring } from "@/components/education/charts";
import { ErrorBox, PHASE, RowsSkeleton, StatCard, stagger } from "@/components/education/ui";
import { useAsync } from "@/lib/hooks/useAsync";
import { dateTime, eduApi, errorText, type ExamParticipant } from "@/lib/educationApi";

const STATE: Record<ExamParticipant["state"], { label: string; cls: string }> = {
  not_started: { label: "Boshlamagan", cls: "tint-amber" },
  in_progress: { label: "Davom etmoqda", cls: "tint-blue" },
  finished: { label: "Yakunlagan", cls: "tint-green" },
};

/** Live board: refreshes every 10 seconds while the exam can still change. */
export default function ExamBoardPage() {
  const { centerId, examId } = useParams<{ centerId: string; examId: string }>();
  const toast = useToast();
  const confirm = useConfirm();
  const { data, loading, error, reload } = useAsync(() => eduApi.examBoard(centerId, examId), [centerId, examId]);

  useEffect(() => {
    if (!data || data.phase === "ended" || data.phase === "cancelled") return;
    const id = window.setInterval(() => document.visibilityState === "visible" && reload(), 10_000);
    return () => window.clearInterval(id);
  }, [data, reload]);

  const cancel = async () => {
    if (!(await confirm({ title: "Imtihonni bekor qilasizmi?", message: "Barcha ishtirokchilarga xabar yuboriladi.", confirmLabel: "Bekor qilish", danger: true }))) return;
    try {
      await eduApi.cancelExam(centerId, examId);
      toast.success("Imtihon bekor qilindi");
      reload();
    } catch (e) {
      toast.error(errorText(e));
    }
  };

  if (loading && !data) return <RowsSkeleton rows={3} />;
  if (!data) return <ErrorBox message={error ?? "Imtihon topilmadi"} />;
  const total = data.participants.length || 1;

  return (
    <div>
      <Link href={`/education/manage/${centerId}/exams`} className="focusable mb-4 inline-flex items-center gap-1.5 rounded text-sm text-muted hover:text-primary"><ArrowLeft className="h-4 w-4" /> Imtihonlar</Link>
      <header className="mb-6 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2.5 text-2xl font-extrabold tracking-tight text-ink">
            {data.phase === "live" && <span className="edu-live-dot h-3 w-3 rounded-full bg-green-500" aria-hidden />} {data.title}
          </h1>
          <p className="mt-1 text-sm text-muted">{data.test_title} · {data.question_count} savol · {data.duration_minutes} daqiqa</p>
          <p className="text-sm text-muted">{dateTime(data.start_at)} → {dateTime(data.end_at)}</p>
        </div>
        <div className="flex items-center gap-3">
          <span className={`rounded-full px-3 py-1 text-xs font-bold ${PHASE[data.phase].cls}`}>{PHASE[data.phase].label}</span>
          {(data.phase === "upcoming" || data.phase === "live") && <button type="button" className="btn-ghost focusable" onClick={cancel}>Bekor qilish</button>}
        </div>
      </header>
      <ErrorBox message={error} />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard index={0} icon={Hourglass} tone="amber" label="Hali boshlamaganlar" value={data.not_started} />
        <StatCard index={1} icon={PlayCircle} label="Davom etayotganlar" value={data.in_progress} />
        <StatCard index={2} icon={CheckCircle2} tone="green" label="Yakunlaganlar" value={data.finished} />
        <div className="card edu-rise flex items-center justify-center p-3" style={stagger(3)}><Ring value={data.average_percentage} label="O'rtacha natija" size={104} /></div>
      </div>

      <div className="mt-4 flex h-2.5 overflow-hidden rounded-full bg-card-hover" role="img" aria-label="Ishtirokchilar holati">
        <div className="bg-green-500 transition-all duration-700" style={{ width: `${(100 * data.finished) / total}%` }} />
        <div className="bg-primary transition-all duration-700" style={{ width: `${(100 * data.in_progress) / total}%` }} />
      </div>

      <div className="card mt-6 overflow-x-auto">
        <table className="w-full min-w-[640px] text-left text-sm">
          <thead className="border-b border-line text-xs uppercase tracking-wide text-muted"><tr><th className="px-4 py-3">O&apos;quvchi</th><th className="px-4 py-3">Guruh</th><th className="px-4 py-3">Holat</th><th className="px-4 py-3">Natija</th><th className="px-4 py-3">Topshirgan</th></tr></thead>
          <tbody className="divide-y divide-line">
            {data.participants.map((p) => (
              <tr key={p.user_id} className="transition-colors hover:bg-card-hover">
                <td className="px-4 py-3 font-medium text-ink">{p.name ?? "Ismsiz"}</td>
                <td className="px-4 py-3 text-muted">{p.groups.join(", ") || "—"}</td>
                <td className="px-4 py-3"><span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${STATE[p.state].cls}`}>{STATE[p.state].label}</span></td>
                <td className="px-4 py-3 text-ink">{p.percentage !== null ? `${p.percentage}% (${p.correct}/${p.total})` : "—"}</td>
                <td className="px-4 py-3 text-muted">{dateTime(p.submitted_at)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
