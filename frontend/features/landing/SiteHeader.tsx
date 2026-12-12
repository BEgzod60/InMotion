"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { ChevronDown, Menu, Moon, Search, Sun } from "lucide-react";
import { LanguageSwitcher } from "@/components/ui/LanguageSwitcher";
import { useLanguage } from "@/components/providers/LanguageProvider";
import type { MessageKey } from "@/lib/i18n/messages";
import { MobileDrawer } from "@/components/ui/MobileDrawer";
import { useTheme } from "@/lib/hooks/useTheme";

const NAV: { href: string; label: MessageKey; hasMenu?: boolean }[] = [
  { href: "/", label: "nav.home" },
  { href: "/app/tests", label: "nav.exams", hasMenu: true },
  { href: "/app/about", label: "nav.about" },
  { href: "/#narxlar", label: "nav.pricing" },
  { href: "/#faq", label: "nav.faq" },
  { href: "/#blog", label: "nav.blog" },
];

export function SiteHeader({ onSignIn }: { onSignIn: () => void }) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [theme, toggleTheme] = useTheme();
  const { t } = useLanguage();

  return (
    <header className="sticky top-0 z-40 border-b border-line bg-bg/90 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-[1320px] items-center gap-4 px-4 sm:px-6">
        <div className="flex flex-1 items-center">
          <Link href="/" className="focusable flex shrink-0 items-center gap-2 rounded-xl">
            <Image
              src="/images/m-logo.png"
              alt=""
              width={36}
              height={36}
              className="h-9 w-9 object-contain"
              priority
            />
            <span className="text-xl font-extrabold tracking-tight text-ink">
              <span className="text-primary">In</span>Motion
            </span>
          </Link>
        </div>

        <nav className="hidden items-center justify-center gap-1 lg:flex" aria-label={t("nav.mainMenu")}>
          {NAV.map((item) => (
            <Link
              key={item.label}
              href={item.href}
              /* The blue rule under the label is the hover affordance, so the
                 grey hover plate is gone — two signals for one state read as
                 noise. It grows from the centre and the active link keeps it. */
              className={`focusable relative flex items-center gap-1 rounded-lg px-3 py-2 text-sm font-medium transition-colors
                after:absolute after:inset-x-3 after:bottom-1 after:h-0.5 after:origin-center after:rounded-full
                after:bg-primary after:transition-transform after:duration-200 after:content-[''] ${
                  item.href === "/"
                    ? "text-primary after:scale-x-100"
                    : "text-muted after:scale-x-0 hover:text-ink hover:after:scale-x-100"
                }`}
            >
              {t(item.label)}
              {item.hasMenu && <ChevronDown className="h-3.5 w-3.5" aria-hidden />}
            </Link>
          ))}
        </nav>

        <div className="flex flex-1 items-center justify-end gap-2">
          <Link
            href="/search"
            aria-label={t("search.label")}
            className="focusable hidden rounded-xl p-2.5 text-muted transition-colors hover:bg-card-hover hover:text-ink sm:block"
          >
            <Search className="h-[18px] w-[18px]" />
          </Link>

          <button
            type="button"
            onClick={toggleTheme}
            aria-label={theme === "dark" ? t("theme.toLight") : t("theme.toDark")}
            className="focusable hidden rounded-xl p-2.5 text-muted transition-colors hover:bg-card-hover hover:text-ink lg:block"
          >
            {theme === "dark" ? <Sun className="h-[18px] w-[18px]" /> : <Moon className="h-[18px] w-[18px]" />}
          </button>

          {/* On phones the theme and language controls live in the menu drawer. */}
          <div className="hidden lg:block">
            <LanguageSwitcher />
          </div>

          <button type="button" onClick={onSignIn} className="btn-primary focusable h-10 px-4">
            {t("auth.signIn")}
          </button>

          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            aria-expanded={mobileOpen}
            aria-label={t("nav.menu")}
            className="focusable rounded-xl p-2.5 text-muted hover:bg-card-hover hover:text-ink lg:hidden"
          >
            <Menu className="h-5 w-5" />
          </button>
        </div>
      </div>

      <MobileDrawer
        open={mobileOpen}
        onClose={() => setMobileOpen(false)}
        homeHref="/"
        footer={
          <button
            type="button"
            onClick={() => {
              setMobileOpen(false);
              onSignIn();
            }}
            className="btn-primary focusable h-12 w-full"
          >
            {t("auth.signIn")}
          </button>
        }
      >
        <nav aria-label={t("nav.menu")}>
          <div className="mb-3 flex items-center justify-between gap-3 rounded-xl border border-line bg-card px-3 py-2">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === "dark" ? t("theme.toLight") : t("theme.toDark")}
              className="focusable flex items-center gap-2.5 rounded-lg py-1 text-sm font-semibold text-ink"
            >
              {theme === "dark" ? <Sun className="h-[18px] w-[18px]" /> : <Moon className="h-[18px] w-[18px]" />}
              {theme === "dark" ? t("theme.light") : t("theme.dark")}
            </button>
            <LanguageSwitcher />
          </div>
          <ul className="flex flex-col gap-1">
            {NAV.map((item, i) => (
              <li key={item.label} className="animate-fade-up" style={{ animationDelay: `${80 + i * 35}ms` }}>
                <Link
                  href={item.href}
                  onClick={() => setMobileOpen(false)}
                  className={`focusable block rounded-xl px-4 py-3 text-base font-medium transition-colors ${
                    item.href === "/" ? "bg-primary-tint text-primary" : "text-ink hover:bg-card-hover"
                  }`}
                >
                  {t(item.label)}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </MobileDrawer>
    </header>
  );
}
