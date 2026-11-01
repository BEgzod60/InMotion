"use client";

import {
  Atom,
  Award,
  Bell,
  BarChart3,
  BookOpen,
  Brain,
  Calculator,
  ClipboardList,
  Clock,
  CreditCard,
  Crown,
  Flame,
  Globe,
  GraduationCap,
  Home,
  Languages,
  Library,
  Medal,
  Microscope,
  Music,
  PenTool,
  ScrollText,
  Settings,
  Sparkles,
  Target,
  TrendingUp,
  Trophy,
  Video,
  BookText,
  FlaskConical,
  Headphones,
  Landmark,
  Mic,
  PenLine,
  Scale,
  type LucideIcon,
} from "lucide-react";

/**
 * Icons are chosen by an admin as a plain name on the category row, so the
 * frontend needs a name -> component registry. Unknown names fall back to
 * BookOpen instead of crashing the sidebar.
 */
const REGISTRY: Record<string, LucideIcon> = {
  Atom,
  Award,
  Bell,
  BarChart3,
  BookOpen,
  Brain,
  Calculator,
  ClipboardList,
  Clock,
  CreditCard,
  Crown,
  Flame,
  Globe,
  GraduationCap,
  Home,
  Languages,
  Library,
  Medal,
  Microscope,
  Music,
  PenTool,
  ScrollText,
  Settings,
  Sparkles,
  Target,
  TrendingUp,
  Trophy,
  Video,
  BookText,
  FlaskConical,
  Headphones,
  Landmark,
  Mic,
  PenLine,
  Scale,
};

export const ICON_NAMES = Object.keys(REGISTRY);

export function Icon({
  name,
  className = "h-4 w-4",
}: {
  name: string;
  className?: string;
}) {
  const Component = REGISTRY[name] ?? BookOpen;
  return <Component className={className} aria-hidden />;
}
