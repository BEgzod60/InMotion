"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ClipboardList, Home, Trophy, User } from "lucide-react";

const TABS = [
  { href: "/app", label: "Bosh", icon: Home },
  { href: "/app/tests", label: "Testlar", icon: ClipboardList },
  { href: "/app/results", label: "Natija", icon: Trophy },
  { href: "/app/profile", label: "Profil", icon: User },
];

/** Phone-only bottom navigation: the four places a student actually goes. */
export function MobileTabBar() {
  const pathname = usePathname();
  return (
    <nav
      aria-label="Tezkor menyu"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-bg/95 backdrop-blur-xl lg:hidden"
      style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
    >
      <ul className="mx-auto grid max-w-xl grid-cols-4">
        {TABS.map(({ href, label, icon: IconComponent }) => {
          const active = href === "/app" ? pathname === "/app" : pathname.startsWith(href);
          return (
            <li key={href}>
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                className={`focusable flex flex-col items-center gap-0.5 py-2 text-[11px] font-medium transition-colors ${
                  active ? "text-primary" : "text-muted"
                }`}
              >
                <IconComponent className="h-5 w-5" aria-hidden />
                {label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
