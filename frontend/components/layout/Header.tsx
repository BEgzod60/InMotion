"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Bell, Crown, LogOut, Menu, Moon, Search, Settings, Sun, User } from "lucide-react";
import { useTheme } from "@/lib/hooks/useTheme";
import { logout, type UserOut } from "@/lib/studentApi";

export function Header({
  user,
  onMenuClick,
}: {
  user: UserOut | null;
  onMenuClick: () => void;
}) {
  const router = useRouter();
  const [theme, toggleTheme] = useTheme();
  const [menuOpen, setMenuOpen] = useState(false);
  const [queryText, setQueryText] = useState("");
  const searchRef = useRef<HTMLInputElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  // Ctrl+K focuses search, Escape closes the profile menu.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.ctrlKey && e.key.toLowerCase() === "k") {
        e.preventDefault();
        searchRef.current?.focus();
      }
      if (e.key === "Escape") setMenuOpen(false);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    function onClick(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setMenuOpen(false);
    }
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, []);

  return (
    <header className="sticky top-0 z-30 flex h-16 items-center gap-2 border-b border-line bg-bg/85 px-4 backdrop-blur-xl sm:gap-3 sm:px-6">
      <button
        type="button"
        onClick={onMenuClick}
        className="focusable rounded-xl p-2 text-muted hover:bg-card-hover hover:text-ink lg:hidden"
        aria-label="Menyuni ochish"
      >
        <Menu className="h-5 w-5" />
      </button>

      <form
        className="relative min-w-0 flex-1"
        onSubmit={(e) => {
          e.preventDefault();
          if (queryText.trim()) router.push(`/app/search?q=${encodeURIComponent(queryText.trim())}`);
        }}
        role="search"
      >
        <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
        <input
          ref={searchRef}
          value={queryText}
          onChange={(e) => setQueryText(e.target.value)}
          placeholder="Testlar, darslar yoki mavzularni qidiring..."
          aria-label="Qidiruv"
          className="focusable h-10 w-full rounded-xl border border-line bg-card pl-10 pr-16 text-sm text-ink placeholder:text-muted"
        />
        <kbd className="pointer-events-none absolute right-3 top-1/2 hidden -translate-y-1/2 rounded-md border border-line px-1.5 py-0.5 text-[10px] text-muted sm:block">
          Ctrl K
        </kbd>
      </form>

      <Link href="/app/premium" className="btn-gold hidden h-10 shrink-0 sm:inline-flex">
        <Crown className="h-4 w-4" />
        Premium olish
      </Link>

      <button
        type="button"
        onClick={toggleTheme}
        className="focusable shrink-0 rounded-xl border border-line bg-card p-2.5 text-muted hover:bg-card-hover hover:text-ink"
        aria-label={theme === "dark" ? "Yorug' rejimga o'tish" : "Qorong'i rejimga o'tish"}
      >
        {theme === "dark" ? <Sun className="h-[18px] w-[18px]" /> : <Moon className="h-[18px] w-[18px]" />}
      </button>

      <Link
        href="/app/notifications"
        className="focusable relative shrink-0 rounded-xl border border-line bg-card p-2.5 text-muted hover:bg-card-hover hover:text-ink"
        aria-label="Bildirishnomalar"
      >
        <Bell className="h-[18px] w-[18px]" />
      </Link>

      <div className="relative shrink-0" ref={menuRef}>
        <button
          type="button"
          onClick={() => setMenuOpen((v) => !v)}
          aria-haspopup="menu"
          aria-expanded={menuOpen}
          className="focusable flex items-center gap-2 rounded-xl border border-line bg-card p-1.5 pr-2.5 hover:bg-card-hover"
        >
          <span className="flex h-7 w-7 items-center justify-center rounded-full bg-primary text-xs font-bold text-on-primary">
            {(user?.name ?? "U").charAt(0).toUpperCase()}
          </span>
          <span className="hidden max-w-[120px] truncate text-sm font-medium text-ink sm:block">
            {user?.name ?? "Profil"}
          </span>
        </button>

        {menuOpen && (
          <div
            role="menu"
            className="absolute right-0 top-full mt-2 w-56 animate-fade-up overflow-hidden rounded-2xl border border-line bg-card shadow-lift"
          >
            <div className="border-b border-line px-4 py-3">
              <p className="truncate text-sm font-semibold text-ink">{user?.name ?? "Foydalanuvchi"}</p>
              <p className="text-xs text-muted">{user?.points ?? 0} ball</p>
            </div>
            <Link
              href="/app/profile"
              role="menuitem"
              className="flex items-center gap-2.5 px-4 py-2.5 text-sm text-muted hover:bg-card-hover hover:text-ink"
              onClick={() => setMenuOpen(false)}
            >
              <User className="h-4 w-4" /> Profil
            </Link>
            <Link
              href="/app/settings"
              role="menuitem"
              className="flex items-center gap-2.5 px-4 py-2.5 text-sm text-muted hover:bg-card-hover hover:text-ink"
              onClick={() => setMenuOpen(false)}
            >
              <Settings className="h-4 w-4" /> Sozlamalar
            </Link>
            {(user?.role === "admin" || user?.role === "content_editor") && (
              <Link
                href="/admin"
                role="menuitem"
                className="flex items-center gap-2.5 px-4 py-2.5 text-sm text-muted hover:bg-card-hover hover:text-ink"
                onClick={() => setMenuOpen(false)}
              >
                <Crown className="h-4 w-4" /> Admin panel
              </Link>
            )}
            <button
              type="button"
              role="menuitem"
              onClick={async () => {
                await logout();
                router.replace("/");
              }}
              className="flex w-full items-center gap-2.5 border-t border-line px-4 py-2.5 text-left text-sm text-muted hover:bg-card-hover hover:text-ink"
            >
              <LogOut className="h-4 w-4" /> Chiqish
            </button>
          </div>
        )}
      </div>
    </header>
  );
}
