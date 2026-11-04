"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useLanguage } from "@/components/providers/LanguageProvider";

const TABS = [
  { href: "/parent", key: "edu.pt.children", exact: true },
  { href: "/parent/reports", key: "edu.pt.reports" },
  { href: "/parent/notifications", key: "edu.pt.notifications" },
  { href: "/parent/settings", key: "edu.pt.settings" },
] as const;

/** Tab row shared by the parent portal pages. */
export function ParentNav() {
  const { t } = useLanguage();
  const path = usePathname();
  return (
    <nav aria-label={t("edu.pa.title")} className="mb-6 flex gap-2 overflow-x-auto">
      {TABS.map((tab) => {
        const active = "exact" in tab ? path === tab.href || path.startsWith("/parent/children") : path.startsWith(tab.href);
        return (
          <Link key={tab.href} href={tab.href} aria-current={active ? "page" : undefined}
            className={`focusable shrink-0 rounded-xl px-4 py-2 text-sm font-semibold transition-colors ${active ? "bg-primary text-on-primary" : "bg-card-hover text-muted hover:text-ink"}`}>
            {t(tab.key)}
          </Link>
        );
      })}
    </nav>
  );
}
