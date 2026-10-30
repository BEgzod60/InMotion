"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { BarChart3, BookOpen, ClipboardList, Home, Menu } from "lucide-react";

const TABS = [
  { href: "/app", label: "Bosh sahifa", icon: Home },
  { href: "/app/tests", label: "Testlar", icon: ClipboardList },
  { href: "/app/courses", label: "Kurslar", icon: BookOpen },
  { href: "/app/results", label: "Natijalar", icon: BarChart3 },
];

function isActive(pathname: string, href: string): boolean {
  return href === "/app" ? pathname === "/app" : pathname === href || pathname.startsWith(`${href}/`);
}

/**
 * Thumb-reach tab bar for phones. The four fixed tabs are the pages a
 * student returns to most; "Menyu" opens the full navigation sheet.
 * Hidden from `lg` up, where the top bar carries the navigation.
 */
export function BottomNav({ menuOpen, onMenu }: { menuOpen: boolean; onMenu: () => void }) {
  const pathname = usePathname();

  return (
    <nav
      aria-label="Pastki menyu"
      className="fixed inset-x-0 bottom-0 z-50 border-t border-line bg-bg/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl lg:hidden"
    >
      <ul className="mx-auto grid max-w-md grid-cols-5">
        {TABS.map(({ href, label, icon: IconComponent }) => {
          const active = !menuOpen && isActive(pathname, href);
          return (
            <li key={href}>
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                className={`focusable flex h-16 flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors ${
                  active ? "text-primary" : "text-muted active:text-ink"
                }`}
              >
                <IconComponent className={`h-5 w-5 transition-transform ${active ? "scale-110" : ""}`} aria-hidden />
                {label}
              </Link>
            </li>
          );
        })}
        <li>
          <button
            type="button"
            onClick={onMenu}
            aria-haspopup="dialog"
            aria-expanded={menuOpen}
            className={`focusable flex h-16 w-full flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors ${
              menuOpen ? "text-primary" : "text-muted active:text-ink"
            }`}
          >
            <Menu className="h-5 w-5" aria-hidden />
            Menyu
          </button>
        </li>
      </ul>
    </nav>
  );
}
