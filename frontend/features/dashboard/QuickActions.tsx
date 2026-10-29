"use client";

import Link from "next/link";
import { ClipboardList, GraduationCap, LineChart, ScrollText } from "lucide-react";
import { Reveal } from "@/components/ui/Reveal";

const ACTIONS = [
  {
    href: "/app/tests",
    icon: ClipboardList,
    tint: "tint-blue",
    accent: "acc-blue",
    title: "Yangi test",
    body: "Haqiqiy formatdagi mock testni boshlang",
  },
  {
    href: "/app/courses",
    icon: GraduationCap,
    tint: "tint-violet",
    accent: "acc-violet",
    title: "Kurslar",
    body: "Video darslar bilan bosqichma-bosqich o'rganing",
  },
  {
    href: "/app/results",
    icon: LineChart,
    tint: "tint-green",
    accent: "acc-green",
    title: "Natijalar",
    body: "Ballaringiz va kuchsiz tomonlaringiz tahlili",
  },
  {
    href: "/app/certificates",
    icon: ScrollText,
    tint: "tint-amber",
    accent: "acc-amber",
    title: "Sertifikatlar",
    body: "Yutuqlaringizni tasdiqlovchi hujjatlar",
  },
];

export function QuickActions() {
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {ACTIONS.map(({ href, icon: IconComponent, tint, accent, title, body }, index) => (
        <Reveal key={href} delay={index * 80}>
          <Link
            href={href}
            className={`card neon-card focusable group flex h-full items-start gap-4 p-5 ${accent}`}
          >
            <span
              className={`neon-chip flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${tint}`}
            >
              <IconComponent className="h-5 w-5" aria-hidden />
            </span>
            <span className="min-w-0">
              <span className="neon-title block font-semibold text-ink">{title}</span>
              <span className="mt-1 block text-sm leading-snug text-muted">{body}</span>
            </span>
          </Link>
        </Reveal>
      ))}
    </div>
  );
}
