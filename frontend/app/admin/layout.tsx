"use client";

import { LoadingScreen } from "@/components/ui/LoadingScreen";
import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { ExternalLink, LogOut, Menu, Moon, Sun, X } from "lucide-react";
import { AdminProviders } from "@/components/admin/AdminProviders";
import { TwoFactorGate } from "@/components/admin/TwoFactorGate";
import { Icon } from "@/components/ui/Icon";
import { adminFetch, logout } from "@/lib/adminApi";
import { CurrentUserProvider } from "@/lib/hooks/useCurrentUser";
import { useTheme } from "@/lib/hooks/useTheme";
import type { UserOut } from "@/lib/studentApi";

/**
 * Role gate for the admin panel. The real enforcement lives in the API (every
 * admin route depends on AdminOnly / AdminOrEditor), so changing the URL
 * gets a 403 from the server. This check just avoids showing an empty shell.
 *
 * Admin rights come from the user's role in the database, never from which
 * identity provider they signed in with.
 */
interface NavItem {
  href: string;
  label: string;
  icon: string;
  adminOnly: boolean;
}

const NAV_GROUPS: { heading: string | null; items: NavItem[] }[] = [
  {
    heading: null,
    items: [{ href: "/admin", label: "Bosh sahifa", icon: "Home", adminOnly: false }],
  },
  {
    heading: "Kontent",
    items: [
      { href: "/admin/tests", label: "Imtihonlar", icon: "ClipboardList", adminOnly: false },
      { href: "/admin/questions", label: "Savollar banki", icon: "Brain", adminOnly: false },
      { href: "/admin/imports", label: "AI import", icon: "Sparkles", adminOnly: false },
    ],
  },
  {
    heading: "Tuzilma",
    items: [
      { href: "/admin/categories", label: "Kategoriyalar", icon: "Library", adminOnly: true },
      { href: "/admin/languages", label: "Tillar", icon: "Languages", adminOnly: true },
      { href: "/admin/plans", label: "Obuna tariflari", icon: "Crown", adminOnly: true },
    ],
  },
  {
    heading: "Foydalanuvchilar",
    items: [
      { href: "/admin/users", label: "Foydalanuvchilar", icon: "Target", adminOnly: true },
      { href: "/admin/results", label: "Natijalar", icon: "TrendingUp", adminOnly: true },
      { href: "/admin/reviews", label: "Sharhlar", icon: "Award", adminOnly: true },
      { href: "/admin/education", label: "O'quv markazlari", icon: "GraduationCap", adminOnly: true },
    ],
  },
  {
    heading: "Tizim",
    items: [
      { href: "/admin/settings", label: "Sozlamalar", icon: "Settings", adminOnly: true },
      { href: "/admin/audit", label: "Harakatlar jurnali", icon: "ScrollText", adminOnly: true },
    ],
  },
];

const ROLE_LABEL: Record<string, string> = {
  admin: "Administrator",
  content_editor: "Kontent muharriri",
};

function isActive(pathname: string, href: string): boolean {
  return href === "/admin" ? pathname === "/admin" : pathname === href || pathname.startsWith(`${href}/`);
}

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  const [user, setUser] = useState<UserOut | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [theme, toggleTheme] = useTheme();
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
      .catch(() => router.replace(`/?auth=1&next=${encodeURIComponent(pathname)}`));
  }, [router, pathname]);

  useEffect(() => setDrawerOpen(false), [pathname]);

  if (!ready) {
    return <LoadingScreen />;
  }

  const groups = NAV_GROUPS.map((group) => ({
    ...group,
    items: group.items.filter((item) => !item.adminOnly || user?.role === "admin"),
  })).filter((group) => group.items.length > 0);

  const current = groups.flatMap((g) => g.items).find((item) => isActive(pathname, item.href));

  return (
    <AdminProviders>
      <TwoFactorGate user={user!}>
        <div className="min-h-screen bg-bg">
        {drawerOpen && (
          <div
            className="fixed inset-0 z-40 bg-black/60 backdrop-blur-sm lg:hidden"
            onClick={() => setDrawerOpen(false)}
            aria-hidden
          />
        )}

        <aside
          className={`fixed inset-y-0 left-0 z-50 flex w-[264px] flex-col border-r border-line bg-sidebar transition-transform duration-300 lg:translate-x-0 ${
            drawerOpen ? "translate-x-0" : "-translate-x-full"
          }`}
          aria-label="Admin navigatsiyasi"
        >
          <div className="flex h-20 shrink-0 items-center justify-between px-5">
            <Link href="/admin" className="focusable flex items-center gap-3 rounded-xl">
              <Image src="/images/m-logo.png" alt="" width={36} height={36} className="h-9 w-9 object-contain" />
              <span className="text-lg font-extrabold tracking-tight text-ink">
                <span className="text-primary">In</span>Motion
                <span className="ml-2 rounded-md bg-primary-tint px-1.5 py-0.5 text-xs font-bold text-primary">
                  Admin
                </span>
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

          <nav className="min-h-0 flex-1 overflow-y-auto px-4 pb-6">
            {groups.map((group, index) => (
              <div key={group.heading ?? "top"} className={index === 0 ? "" : "mt-6"}>
                {group.heading && (
                  <p className="mb-2 px-3 text-xs font-bold uppercase tracking-wider text-muted">
                    {group.heading}
                  </p>
                )}
                <ul className="space-y-1">
                  {group.items.map((item) => {
                    const active = isActive(pathname, item.href);
                    return (
                      <li key={item.href}>
                        <Link
                          href={item.href}
                          aria-current={active ? "page" : undefined}
                          className={`focusable flex items-center gap-3.5 rounded-xl px-3.5 py-3 text-[15px] transition-colors ${
                            active
                              ? "bg-primary font-semibold text-on-primary shadow-[0_6px_20px_-8px_rgb(var(--primary)/0.8)]"
                              : "font-medium text-muted hover:bg-card-hover hover:text-ink"
                          }`}
                        >
                          <Icon name={item.icon} className="h-5 w-5 shrink-0" />
                          <span className="truncate">{item.label}</span>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </nav>

          <div className="shrink-0 border-t border-line p-4">
            <div className="flex items-center gap-3 rounded-xl bg-card px-3.5 py-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary text-base font-bold text-on-primary">
                {(user?.name ?? "A").charAt(0).toUpperCase()}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[15px] font-semibold text-ink">{user?.name ?? "Admin"}</span>
                <span className="block text-sm text-muted">{ROLE_LABEL[user?.role ?? ""] ?? user?.role}</span>
              </span>
            </div>
            <button
              type="button"
              onClick={async () => {
                await logout();
                router.replace("/");
              }}
              className="focusable mt-2 flex w-full items-center gap-3.5 rounded-xl px-3.5 py-3 text-left text-[15px] font-medium text-rose-500 hover:bg-rose-500/10"
            >
              <LogOut className="h-5 w-5" />
              Chiqish
            </button>
          </div>
        </aside>

        <div className="flex min-h-screen flex-col lg:pl-[264px]">
          <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-line bg-bg/90 px-4 backdrop-blur-xl sm:px-8">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="focusable rounded-xl p-2.5 text-muted hover:bg-card-hover hover:text-ink lg:hidden"
              aria-label="Menyuni ochish"
            >
              <Menu className="h-5 w-5" />
            </button>
            <span className="text-lg font-bold text-ink">{current?.label ?? "Admin"}</span>

            <div className="ml-auto flex items-center gap-2">
              <Link
                href="/app"
                className="focusable flex items-center gap-2 rounded-xl border border-line bg-card px-4 py-2.5 text-[15px] font-medium text-ink hover:bg-card-hover"
              >
                <ExternalLink className="h-4 w-4" aria-hidden />
                <span className="hidden sm:inline">Saytga o&apos;tish</span>
              </Link>
              <span className="hidden items-center gap-1.5 rounded-xl border border-emerald-500/20 bg-emerald-500/10 px-3 py-2 text-xs font-semibold text-emerald-600 dark:text-emerald-400 sm:inline-flex">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                2FA Faol
              </span>
              <button
                type="button"
                onClick={toggleTheme}
                aria-label={theme === "dark" ? "Yorug' rejimga o'tish" : "Qorong'i rejimga o'tish"}
                className="focusable rounded-xl border border-line bg-card p-2.5 text-muted hover:bg-card-hover hover:text-ink"
              >
                {theme === "dark" ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
              </button>
            </div>
          </header>

          <main className="flex-1 px-4 pb-20 pt-8 sm:px-8">
            <CurrentUserProvider value={user}>{children}</CurrentUserProvider>
          </main>
        </div>
      </div>
      </TwoFactorGate>
    </AdminProviders>
  );
}
