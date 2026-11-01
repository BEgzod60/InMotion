import type { AttemptListItem } from "@/lib/studentApi";
import type { MessageKey } from "@/lib/i18n/messages";
import type { DashboardStats } from "@/types/catalog";

/**
 * Levels are derived from the points the backend already awards (+20 per
 * finished module, +100 per finished mock), so nothing here is stored or
 * invented — it is only a friendlier way to read the same number.
 */
const LEVELS = [
  { name: "lvl.1", from: 0 },
  { name: "lvl.2", from: 100 },
  { name: "lvl.3", from: 300 },
  { name: "lvl.4", from: 700 },
  { name: "lvl.5", from: 1500 },
] as const;

export interface LevelInfo {
  number: number;
  /** Translation key of the level name. */
  name: MessageKey;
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
  /** Translation key of the weekday abbreviation. */
  label: MessageKey;
  active: boolean;
  today: boolean;
}

const WEEKDAYS: MessageKey[] = ["wd.0", "wd.1", "wd.2", "wd.3", "wd.4", "wd.5", "wd.6"]; // Date#getDay() order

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
  /** Translation keys. */
  title: MessageKey;
  hint: MessageKey;
  icon: string;
  value: number;
  goal: number;
}

/** Badges and how far along each is, computed from the dashboard stats. */
export function achievementsFor(stats: DashboardStats | null): Achievement[] {
  const s = stats;
  return [
    { key: "first", title: "ach.first.t", hint: "ach.first.h", icon: "Flame", value: s?.completed_exams ?? 0, goal: 1 },
    { key: "five", title: "ach.five.t", hint: "ach.five.h", icon: "ClipboardList", value: s?.completed_exams ?? 0, goal: 5 },
    { key: "streak", title: "ach.streak.t", hint: "ach.streak.h", icon: "TrendingUp", value: s?.streak_days ?? 0, goal: 3 },
    { key: "q100", title: "ach.q100.t", hint: "ach.q100.h", icon: "Target", value: s?.questions_answered ?? 0, goal: 100 },
    {
      key: "sharp",
      title: "ach.sharp.t",
      hint: "ach.sharp.h",
      icon: "Brain",
      // Both conditions must hold, so progress is the accuracy only once 20 answers exist.
      value: (s?.questions_answered ?? 0) >= 20 ? (s?.accuracy_percent ?? 0) : 0,
      goal: 80,
    },
    { key: "points", title: "ach.points.t", hint: "ach.points.h", icon: "Trophy", value: s?.points ?? 0, goal: 500 },
  ];
}
