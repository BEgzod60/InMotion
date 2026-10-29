"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import Image from "next/image";
import Link from "next/link";
import { LogOut, Menu, X } from "lucide-react";
import { Icon } from "@/components/ui/Icon";
import { adminFetch, logout } from "@/lib/adminApi";
import type { UserOut } from "@/lib/studentApi";

/**
 * Route guard only — FastAPI enforces the real permission on every admin
 * endpoint, so a student who types /admin/users into the URL bar still gets
 * a 403 from the server. This check just avoids showing an empty shell.
 *
 * Admin rights come from the user's role in the database, never from which
 * identity provider they signed in with.
 */
const NAV = [
  { href: "/admin", label: "Bosh sahifa", icon: "Home", adminOnly: false },
  { href: "/admin/categories", label: "Kategoriyalar", icon: "Library", adminOnly: true },
  { href: "/admin/languages", label: "Tillar", icon: "Languages", adminOnly: true },
  { href: "/admin/tests", label: "Imtihonlar", icon: "ClipboardList", adminOnly: false },
  { href: "/admin/questions", label: "Savollar banki", icon: "Brain", adminOnly: false },
  { href: "/admin/courses", label: "Kurslar", icon: "GraduationCap", adminOnly: false },
  { href: "/admin/imports", label: "AI import", icon: "Sparkles", adminOnly: false },
  { href: "/admin/plans", label: "Obuna tariflari", icon: "Crown", adminOnly: true },
  { href: "/admin/users", label: "Foydalanuvchilar", icon: "Target", adminOnly: true },
  { href: "/admin/results", label: "Natijalar", icon: "TrendingUp", adminOnly: true },
  { href: "/admin/settings", label: "Sozlamalar", icon: "Settings", adminOnly: true },
];

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  const [user, setUser] = useState<UserOut | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const pathname = usePathname();
  const router = useRouter();

  useEffect(() => {
    adminFetch<UserOut>("/users/me")
      .then((me) => {
        if (!["admin", "content_editor"].includes(me.role)) {
          router.replace("/app");
          return;
        }
        setUser(me);
        setReady(true);
      })
      .catch(() =>
        router.replace(`/?auth=1&next=${encodeURIComponent(pathname)}`)
      );
  }, [router, pathname]);

  useEffect(() => setDrawerOpen(false), [pathname]);

  if (!ready) return null;

  const items = NAV.filter((item) => !item.adminOnly || user?.role === "admin");

  return (
    <div className="min-h-screen bg-bg">
      {drawerOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/60 backdrop-blur-sm lg:hidden"
          onClick={() => setDrawerOpen(false)}
          aria-hidden
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-[244px] flex-col border-r border-line bg-sidebar transition-transform duration-300 lg:translate-x-0 ${
          drawerOpen ? "translate-x-0" : "-translate-x-full"
        }`}
        aria-label="Admin navigatsiyasi"
      >
        <div className="flex h-16 shrink-0 items-center justify-between px-4">
          <Link href="/admin" className="focusable flex items-center gap-2.5 rounded-xl">
            <Image src="/images/logo.png" alt="" width={32} height={32} className="h-8 w-8 object-contain" />
            <span className="text-base font-extrabold tracking-tight text-ink">
              <span className="text-primary">UP</span>score
              <span className="ml-1.5 text-xs font-medium text-muted">Admin</span>
            </span>
          </Link>
          <button
            type="button"
            onClick={() => setDrawerOpen(false)}
            className="focusable rounded-lg p-2 text-muted hover:bg-card-hover hover:text-ink lg:hidden"
            aria-label="Menyuni yopish"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="min-h-0 flex-1 overflow-y-auto px-3 pb-4">
          <ul className="space-y-0.5">
            {items.map((item) => {
              const active = pathname === item.href;
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    className={`focusable flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition-colors ${
                      active
                        ? "bg-primary font-semibold text-on-primary"
                        : "text-muted hover:bg-card-hover hover:text-ink"
                    }`}
                  >
                    <Icon name={item.icon} className="h-[18px] w-[18px] shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>

        <div className="shrink-0 space-y-1 border-t border-line p-3">
          <Link
            href="/app"
            className="focusable flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm text-muted hover:bg-card-hover hover:text-ink"
          >
            <Icon name="GraduationCap" className="h-[18px] w-[18px]" />
            O&apos;quvchi ko&apos;rinishi
          </Link>
          <button
            type="button"
            onClick={async () => {
              await logout();
              router.replace("/");
            }}
            className="focusable flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm text-rose-300 hover:bg-rose-500/10"
          >
            <LogOut className="h-[18px] w-[18px]" />
            Chiqish
          </button>
        </div>
      </aside>

      <div className="flex min-h-screen flex-col lg:pl-[244px]">
        <header className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b border-line bg-bg/85 px-4 backdrop-blur-xl lg:hidden">
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            className="focusable rounded-xl p-2 text-muted hover:bg-card-hover hover:text-ink"
            aria-label="Menyuni ochish"
          >
            <Menu className="h-5 w-5" />
          </button>
          <span className="font-semibold text-ink">UPscore Admin</span>
        </header>
        <main className="flex-1 px-4 pb-16 pt-6 sm:px-6">{children}</main>
      </div>
    </div>
  );
}
