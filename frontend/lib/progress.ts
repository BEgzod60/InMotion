import type { AttemptListItem } from "@/lib/studentApi";
import type { DashboardStats } from "@/types/catalog";

/**
 * Levels are derived from the points the backend already awards (+20 per
 * finished module, +100 per finished mock), so nothing here is stored or
 * invented — it is only a friendlier way to read the same number.
 */
const LEVELS = [
  { name: "Yangi boshlovchi", from: 0 },
  { name: "Izlanuvchi", from: 100 },
  { name: "Bilimdon", from: 300 },
  { name: "Usta", from: 700 },
  { name: "Chempion", from: 1500 },
];

export interface LevelInfo {
  number: number;
  name: string;
  points: number;
  /** Points where the next level starts, or null at the top. */
  nextAt: number | null;
  /** 0–100 progress through the current level. */
  percent: number;
}

export function levelFor(points: number): LevelInfo {
  let index = 0;
  LEVELS.forEach((level, i) => {
    if (points >= level.from) index = i;
  });
  const current = LEVELS[index];
  const next = LEVELS[index + 1];
  const percent = next ? ((points - current.from) / (next.from - current.from)) * 100 : 100;
  return {
    number: index + 1,
    name: current.name,
    points,
    nextAt: next ? next.from : null,
    percent: Math.max(0, Math.min(100, percent)),
  };
}

export interface WeekDay {
  label: string;
  active: boolean;
  today: boolean;
}

const WEEKDAYS = ["Ya", "Du", "Se", "Ch", "Pa", "Ju", "Sh"]; // Date#getDay() order

const dayKey = (d: Date) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;

/** The last seven days, today last, each marked if a test was started that day. */
export function weekActivity(attempts: AttemptListItem[]): WeekDay[] {
  const busy = new Set(attempts.map((a) => dayKey(new Date(a.started_at))));
  return Array.from({ length: 7 }).map((_, i) => {
    const date = new Date();
    date.setDate(date.getDate() - (6 - i));
    return { label: WEEKDAYS[date.getDay()], active: busy.has(dayKey(date)), today: i === 6 };
  });
}

export interface Achievement {
  key: string;
  title: string;
  hint: string;
  icon: string;
  value: number;
  goal: number;
}

/** Badges and how far along each is, computed from the dashboard stats. */
export function achievementsFor(stats: DashboardStats | null): Achievement[] {
  const s = stats;
  return [
    { key: "first", title: "Birinchi qadam", hint: "Birinchi testni yakunlang", icon: "Flame", value: s?.completed_exams ?? 0, goal: 1 },
    { key: "five", title: "Mashqchi", hint: "5 ta testni yakunlang", icon: "ClipboardList", value: s?.completed_exams ?? 0, goal: 5 },
    { key: "streak", title: "Barqaror", hint: "3 kun ketma-ket mashq qiling", icon: "TrendingUp", value: s?.streak_days ?? 0, goal: 3 },
    { key: "q100", title: "Savol ovchisi", hint: "100 ta savolga javob bering", icon: "Target", value: s?.questions_answered ?? 0, goal: 100 },
    {
      key: "sharp",
      title: "Aniq nishon",
      hint: "20+ savolda 80% aniqlik",
      icon: "Brain",
      // Both conditions must hold, so progress is the accuracy only once 20 answers exist.
      value: (s?.questions_answered ?? 0) >= 20 ? (s?.accuracy_percent ?? 0) : 0,
      goal: 80,
    },
    { key: "points", title: "Ball yig'uvchi", hint: "500 ball to'plang", icon: "Trophy", value: s?.points ?? 0, goal: 500 },
  ];
}
