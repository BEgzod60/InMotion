"use client";

import { useEffect } from "react";
import { X, type LucideIcon } from "lucide-react";
import { CountUp } from "@/components/ui/CountUp";
import { dateOnly } from "@/lib/educationApi";

export function timeAgo(iso: string): string {
  const diff = Math.max(0, Date.now() - new Date(iso).getTime());
  const m = Math.floor(diff / 60_000);
  if (m < 1) return "hozirgina";
  if (m < 60) return `${m} daqiqa oldin`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h} soat oldin`;
  const d = Math.floor(h / 24);
  return d < 30 ? `${d} kun oldin` : dateOnly(iso);
}

const STATUS: Record<string, { label: string; cls: string }> = {
  pending: { label: "Kutilmoqda", cls: "tint-amber" },
  approved: { label: "Tasdiqlangan", cls: "tint-green" },
  rejected: { label: "Rad etilgan", cls: "tint-pink" },
  accepted: { label: "Qabul qilingan", cls: "tint-green" },
  cancelled: { label: "Bekor qilingan", cls: "tint-pink" },
  expired: { label: "Muddati tugagan", cls: "tint-amber" },
  draft: { label: "Qoralama", cls: "tint-amber" },
  published: { label: "E'lon qilingan", cls: "tint-green" },
  archived: { label: "Arxivlangan", cls: "tint-violet" },
  active: { label: "Faol", cls: "tint-green" },
  blocked: { label: "Bloklangan", cls: "tint-pink" },
};

export function StatusBadge({ status }: { status: string }) {
  const s = STATUS[status] ?? { label: status, cls: "tint-blue" };
  return <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${s.cls}`}>{s.label}</span>;
}

export const ROLE_LABEL: Record<string, string> = { owner: "Markaz egasi", teacher: "O'qituvchi", student: "O'quvchi" };

export function CenterLogo({ src, name, size = 48 }: { src: string | null; name: string; size?: number }) {
  const letter = name.trim().charAt(0).toUpperCase() || "M";
  return src ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={src} alt="" width={size} height={size} className="shrink-0 rounded-xl border border-line bg-card object-cover" style={{ width: size, height: size }} />
  ) : (
    <span
      aria-hidden
      className="flex shrink-0 items-center justify-center rounded-xl bg-primary-tint font-bold text-primary"
      style={{ width: size, height: size, fontSize: size / 2.4 }}
    >
      {letter}
    </span>
  );
}

export function ErrorBox({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <p role="alert" className="mb-4 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-600 dark:text-red-300">
      {message}
    </p>
  );
}

export function RowsSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <div className="space-y-3" aria-busy="true">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="skeleton h-16 w-full" />
      ))}
    </div>
  );
}

export function Modal({ title, onClose, children, wide }: { title: string; onClose: () => void; children: React.ReactNode; wide?: boolean }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div className="edu-fade fixed inset-0 z-50 flex items-end justify-center bg-navy/50 p-0 backdrop-blur-[2px] sm:items-center sm:p-4" onMouseDown={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onMouseDown={(e) => e.stopPropagation()}
        className={`edu-pop max-h-[92vh] w-full overflow-y-auto rounded-t-2xl border border-line bg-card p-5 shadow-lift sm:rounded-2xl sm:p-6 ${wide ? "sm:max-w-2xl" : "sm:max-w-md"}`}
      >
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 className="text-lg font-bold text-ink">{title}</h2>
          <button type="button" onClick={onClose} aria-label="Yopish" className="focusable rounded-lg p-1.5 text-muted hover:bg-card-hover hover:text-ink">
            <X className="h-5 w-5" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export const inputCls =
  "focusable w-full rounded-xl border border-line bg-card px-3.5 py-2.5 text-sm text-ink placeholder:text-muted/70 focus:border-primary";

export function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-medium text-ink">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-muted">{hint}</span>}
    </label>
  );
}

export function Pager({ total, limit, offset, onChange }: { total: number; limit: number; offset: number; onChange: (offset: number) => void }) {
  if (total <= limit) return null;
  const page = Math.floor(offset / limit) + 1;
  const pages = Math.ceil(total / limit);
  return (
    <div className="mt-4 flex items-center justify-between gap-3 text-sm text-muted">
      <span>
        {offset + 1}–{Math.min(offset + limit, total)} / {total}
      </span>
      <div className="flex gap-2">
        <button type="button" className="btn-ghost focusable" disabled={page <= 1} onClick={() => onChange(Math.max(0, offset - limit))}>
          Oldingi
        </button>
        <button type="button" className="btn-ghost focusable" disabled={page >= pages} onClick={() => onChange(offset + limit)}>
          Keyingi
        </button>
      </div>
    </div>
  );
}

const TONES: Record<string, string> = { blue: "tint-blue", green: "tint-green", amber: "tint-amber", pink: "tint-pink", violet: "tint-violet" };

export function StatCard({
  label, value, hint, icon: Icon, tone = "blue", index = 0, suffix = "",
}: {
  label: string;
  value: string | number | null;
  hint?: string;
  icon?: LucideIcon;
  tone?: keyof typeof TONES;
  index?: number;
  suffix?: string;
}) {
  return (
    <div className="card edu-rise edu-lift p-5" style={{ "--i": index } as React.CSSProperties}>
      <div className="flex items-start justify-between gap-3">
        <p className="text-sm text-muted">{label}</p>
        {Icon && (
          <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${TONES[tone]}`}>
            <Icon className="h-[18px] w-[18px]" />
          </span>
        )}
      </div>
      <p className="mt-2 text-3xl font-extrabold tracking-tight text-ink tabular-nums">
        {value === null ? "—" : typeof value === "number" ? <CountUp value={value} suffix={suffix} duration={1100} /> : value}
      </p>
      {hint && <p className="mt-1 text-xs text-muted">{hint}</p>}
    </div>
  );
}

/** Staggered entrance: `<div className="edu-rise" style={stagger(i)}>`. */
export const stagger = (i: number) => ({ "--i": i }) as React.CSSProperties;

export const PHASE: Record<"upcoming" | "live" | "ended" | "cancelled", { label: string; cls: string }> = {
  upcoming: { label: "Kutilmoqda", cls: "tint-amber" },
  live: { label: "Jonli", cls: "tint-green" },
  ended: { label: "Yakunlangan", cls: "tint-violet" },
  cancelled: { label: "Bekor qilingan", cls: "tint-pink" },
};

