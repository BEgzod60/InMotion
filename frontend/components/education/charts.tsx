"use client";

import { useEffect, useState } from "react";
import { useLanguage } from "@/components/providers/LanguageProvider";

/** Small dependency-free SVG/CSS charts with entrance animations. */

export function HBars({
  rows,
  unit = "%",
  max = 100,
  empty,
}: {
  rows: { label: string; value: number; hint?: string }[];
  unit?: string;
  max?: number;
  empty?: string;
}) {
  const { t } = useLanguage();
  if (rows.length === 0) return <p className="py-6 text-center text-sm text-muted">{empty ?? t("edu.ch.empty")}</p>;
  return (
    <ul className="space-y-3">
      {rows.map((r, i) => (
        <li key={r.label} style={{ "--i": i } as React.CSSProperties}>
          <div className="mb-1 flex items-baseline justify-between gap-3 text-sm">
            <span className="min-w-0 truncate font-medium text-ink">{r.label}</span>
            <span className="shrink-0 tabular-nums text-muted">
              <b className="text-ink">{r.value}{unit}</b>{r.hint ? ` · ${r.hint}` : ""}
            </span>
          </div>
          <div className="h-2.5 overflow-hidden rounded-full bg-card-hover" role="img" aria-label={`${r.label}: ${r.value}${unit}`}>
            <div className="edu-bar-x h-full rounded-full bg-gradient-to-r from-primary to-sky" style={{ width: `${Math.min(100, (r.value / max) * 100)}%`, "--i": i } as React.CSSProperties} />
          </div>
        </li>
      ))}
    </ul>
  );
}

export function Histogram({ bars }: { bars: { label: string; count: number }[] }) {
  const { t } = useLanguage();
  const peak = Math.max(1, ...bars.map((b) => b.count));
  return (
    <div className="flex h-44 items-end gap-3" role="img" aria-label={t("edu.ch.dist")}>
      {bars.map((b, i) => (
        <div key={b.label} className="flex h-full flex-1 flex-col justify-end text-center">
          <span className="mb-1 text-xs font-semibold tabular-nums text-ink">{b.count}</span>
          <div className="edu-bar-y w-full rounded-t-lg bg-gradient-to-t from-primary to-sky" style={{ height: `${(b.count / peak) * 100}%`, minHeight: b.count ? 6 : 2, opacity: b.count ? 1 : 0.25, "--i": i } as React.CSSProperties} />
          <span className="mt-1.5 text-[11px] text-muted">{b.label}</span>
        </div>
      ))}
    </div>
  );
}

export function TrendLine({ points }: { points: { date: string; average: number; attempts: number }[] }) {
  const { t } = useLanguage();
  if (points.length === 0) return <p className="py-6 text-center text-sm text-muted">{t("edu.ch.empty")}</p>;
  const W = 600;
  const H = 180;
  const pad = 24;
  const xs = points.map((_, i) => pad + (points.length === 1 ? (W - 2 * pad) / 2 : (i * (W - 2 * pad)) / (points.length - 1)));
  const ys = points.map((p) => H - pad - (p.average / 100) * (H - 2 * pad));
  const line = xs.map((x, i) => `${i ? "L" : "M"}${x.toFixed(1)},${ys[i].toFixed(1)}`).join(" ");
  const area = `${line} L${xs[xs.length - 1].toFixed(1)},${H - pad} L${xs[0].toFixed(1)},${H - pad} Z`;
  const len = Math.ceil(points.length * 140);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-48 w-full" role="img" aria-label={t("edu.ch.trend")}>
      <defs>
        <linearGradient id="trend-fill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="rgb(var(--primary))" stopOpacity="0.28" />
          <stop offset="100%" stopColor="rgb(var(--primary))" stopOpacity="0" />
        </linearGradient>
      </defs>
      {[0, 50, 100].map((g) => {
        const y = H - pad - (g / 100) * (H - 2 * pad);
        return (
          <g key={g}>
            <line x1={pad} x2={W - pad} y1={y} y2={y} stroke="rgb(var(--line))" strokeDasharray="4 4" />
            <text x={0} y={y + 4} fontSize="10" fill="rgb(var(--muted))">{g}</text>
          </g>
        );
      })}
      <path d={area} fill="url(#trend-fill)" className="edu-fade" />
      <path d={line} fill="none" stroke="rgb(var(--primary))" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" className="edu-draw" style={{ "--len": len } as React.CSSProperties} />
      {points.map((p, i) => (
        <circle key={p.date} cx={xs[i]} cy={ys[i]} r="3.5" fill="rgb(var(--card))" stroke="rgb(var(--primary))" strokeWidth="2" className="edu-fade" style={{ animationDelay: `${0.5 + i * 0.05}s` }}>
          <title>{`${p.date}: ${p.average}% (${p.attempts} ta)`}</title>
        </circle>
      ))}
      <text x={pad} y={H - 4} fontSize="10" fill="rgb(var(--muted))">{points[0].date.slice(5)}</text>
      <text x={W - pad} y={H - 4} fontSize="10" textAnchor="end" fill="rgb(var(--muted))">{points[points.length - 1].date.slice(5)}</text>
    </svg>
  );
}

export function Ring({ value, label, size = 120 }: { value: number | null; label: string; size?: number }) {
  const r = 46;
  const c = 2 * Math.PI * r;
  const [shown, setShown] = useState(0);
  useEffect(() => {
    const id = window.requestAnimationFrame(() => setShown(value ?? 0)); // animate from empty on mount
    return () => window.cancelAnimationFrame(id);
  }, [value]);
  return (
    <div className="flex flex-col items-center" role="img" aria-label={`${label}: ${value ?? "—"}%`}>
      <svg width={size} height={size} viewBox="0 0 120 120">
        <circle cx="60" cy="60" r={r} fill="none" stroke="rgb(var(--card-hover))" strokeWidth="11" />
        <circle cx="60" cy="60" r={r} fill="none" stroke="rgb(var(--primary))" strokeWidth="11" strokeLinecap="round" transform="rotate(-90 60 60)" strokeDasharray={c} strokeDashoffset={c - (c * shown) / 100} style={{ transition: "stroke-dashoffset 1.2s cubic-bezier(.2,.7,.2,1)" }} />
        <text x="60" y="66" textAnchor="middle" fontSize="22" fontWeight="800" fill="rgb(var(--ink))">{value === null ? "—" : `${value}%`}</text>
      </svg>
      <span className="mt-1 text-sm text-muted">{label}</span>
    </div>
  );
}
