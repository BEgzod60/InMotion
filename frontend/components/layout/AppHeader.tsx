"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Bell,
  ChevronDown,
  ChevronRight,
  Crown,
  GraduationCap,
  LogOut,
  Menu,
  Moon,
  Search,
  Settings,
  Sun,
  User,
} from "lucide-react";
import { NotificationBell } from "@/components/education/NotificationBell";
import { LanguageSwitcher } from "@/components/ui/LanguageSwitcher";
import { useLanguage } from "@/components/providers/LanguageProvider";
import { Avatar } from "@/components/ui/Avatar";
import { Icon } from "@/components/ui/Icon";
import { MobileDrawer } from "@/components/ui/MobileDrawer";
import { Skeleton } from "@/components/ui/Skeleton";
import { useIsMiniApp } from "@/lib/hooks/useIsMiniApp";
import { useTheme } from "@/lib/hooks/useTheme";
import { subscriptionOf } from "@/lib/subscription";
import { logout, type UserOut } from "@/lib/studentApi";
import type { NavItem } from "@/types/catalog";

/** Route for a navigation row; the taxonomy itself is never hardcoded. */
export function hrefFor(item: NavItem): string {
  switch (item.kind) {
    case "category":
      return `/app/category/${item.slug}`;
    case "language":
      return `/app/language/${item.slug}`;
    case "part":
      // slug is "<category>/<part>"
      return `/app/category/${item.slug}`;
    default:
      return item.slug === "app" ? "/app" : `/app/${item.slug}`;
  }
}

// "Testlar" and "Kurslar" are deliberately not in the menu: each direction
// (Milliy sertifikat, Tillar, IELTS, SAT, ...) is its own entry instead. The
// other static rows (results, live lessons, ...) are reachable from the
// dashboard, the user menu and the mobile menu, not the top bar.
const HIDDEN = new Set(["tests", "courses"]);

function isActive(pathname: string, href: string): boolean {
  return href === "/app" ? pathname === "/app" : pathname === href || pathname.startsWith(`${href}/`);
}

/** Same look as the landing header: plain label, with a blue rule under it
    that is full width when current and grows from the centre on hover. */
function pillClass(active: boolean): string {
  return `focusable relative flex items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-3 text-[15px] font-medium transition-colors xl:px-4
    after:absolute after:inset-x-3 after:bottom-1 xl:after:inset-x-4 after:h-0.5 after:origin-center after:rounded-full
    after:bg-primary after:transition-transform after:duration-200 after:content-[''] ${
      active
        ? "text-primary after:scale-x-100"
        : "text-muted after:scale-x-0 hover:text-ink hover:after:scale-x-100"
    }`;
}

/** Highlighted entry for a category with an accent colour: a bordered, tinted
    pill with a soft glow on hover, so it reads as separate from the plain links. */
function accentPillClass(): string {
  return "focusable flex items-center gap-2 whitespace-nowrap rounded-full border px-4 py-2 text-[15px] font-semibold text-ink transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_0_22px_var(--glow)]";
}

/** "O'quv markazlari": its own look (violet-to-blue gradient rim, shimmer, "YANGI"
    tag) so it reads as a separate product area, not another exam direction. */
function EducationPill({ active }: { active: boolean }) {
  return (
    <Link
      href="/education"
      aria-current={active ? "page" : undefined}
      className="focusable group relative ml-1 flex shrink-0 items-center rounded-full bg-gradient-to-r from-[#7C5CFF] via-[#0165FE] to-[#38BDF8] p-[1.5px] transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_0_22px_rgb(1_101_254/0.45)]"
    >
      <span className={`relative flex items-center gap-2 overflow-hidden rounded-full px-4 py-2 text-[15px] font-semibold ${active ? "bg-primary-tint text-primary" : "bg-bg text-ink"}`}>
        <GraduationCap className="h-4 w-4 text-[#5B6CFF]" aria-hidden />
        <span className="whitespace-nowrap">O&apos;quv markazlari</span>
        <span aria-hidden className="absolute inset-y-0 -left-1/2 w-1/3 -skew-x-12 bg-gradient-to-r from-transparent via-[#0165FE]/20 to-transparent opacity-0 group-hover:animate-[edu-sheen_0.9s_ease] group-hover:opacity-100" />
      </span>
      <span className="absolute -right-2.5 -top-3 rounded-full bg-[#FF4D6D] px-1.5 py-[1px] text-[9px] font-extrabold uppercase tracking-wide text-white shadow">Yangi</span>
    </Link>
  );
}

/** Hover-or-click dropdown pill used for each direction in the top bar. */
function Dropdown({
  label,
  href,
  active,
  accent,
  icon,
  hasMenu = true,
  children,
}: {
  label: string;
  href?: string;
  active: boolean;
  /** Hex colour: renders the entry as a highlighted, separate pill. */
  accent?: string | null;
  icon?: string;
  /** False when there is nothing to drop down: no chevron, no empty panel. */
  hasMenu?: boolean;
  children: (close: () => void) => React.ReactNode;
}) {
  const { t } = useLanguage();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const close = () => setOpen(false);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div
      ref={ref}
      className="relative"
      onMouseEnter={() => hasMenu && setOpen(true)}
      onMouseLeave={() => setOpen(false)}
    >
      <div
        className={accent ? accentPillClass() : pillClass(active)}
        style={
          accent
            ? ({
                borderColor: `${accent}${active ? "ff" : "66"}`,
                backgroundColor: `${accent}${active ? "38" : "1f"}`,
                "--glow": `${accent}99`,
              } as React.CSSProperties)
            : undefined
        }
      >
        {accent && icon && (
          <span style={{ color: accent }}>
            <Icon name={icon} className="h-[18px] w-[18px]" />
          </span>
        )}
        {href ? (
          <Link href={href} className="focusable rounded-md" onClick={close}>
            {label}
          </Link>
        ) : (
          <button type="button" className="focusable rounded-md" onClick={() => setOpen((v) => !v)}>
            {label}
          </button>
        )}
        {hasMenu && (
        <button
          type="button"
          aria-label={t(open ? "nav.closeMenu" : "nav.openMenu", { label })}
          aria-expanded={open}
          onClick={() => setOpen((v) => !v)}
          className="focusable -mr-1 rounded-md p-0.5"
        >
          <ChevronDown className={`h-3.5 w-3.5 transition-transform duration-200 ${open ? "rotate-180" : ""}`} />
        </button>
        )}
      </div>

      {open && hasMenu && (
        <div className="absolute left-0 top-full z-50 pt-2">
          <div className="max-h-[70vh] w-80 animate-fade-up overflow-y-auto rounded-2xl border border-line bg-card p-2 shadow-lift">
            {children(close)}
          </div>
        </div>
      )}
    </div>
  );
}

function MenuLink({
  item,
  onNavigate,
  depth = 0,
}: {
  item: NavItem;
  onNavigate: () => void;
  depth?: number;
}) {
  const pathname = usePathname();
  const { tx } = useLanguage();
  const href = hrefFor(item);
  return (
    <Link
      href={href}
      onClick={onNavigate}
      aria-current={isActive(pathname, href) ? "page" : undefined}
      className={`focusable flex items-center gap-3.5 rounded-xl px-4 py-3 text-base transition-colors hover:bg-card-hover ${
        isActive(pathname, href) ? "font-semibold text-primary" : "text-ink"
      }`}
      style={depth ? { paddingLeft: `${16 + depth * 18}px` } : undefined}
    >
      <Icon name={item.icon} className="h-5 w-5 shrink-0 text-muted" />
      <span className="truncate">{tx(item.label)}</span>
      {item.badge && (
        <span className="ml-auto shrink-0 rounded-md bg-card-hover px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-muted">
          {item.badge}
        </span>
      )}
    </Link>
  );
}

/** A row plus its children, flattened — used by the dropdown and the mobile sheet. */
function MenuTree({ items, onNavigate }: { items: NavItem[]; onNavigate: () => void }) {
  return (
    <>
      {items.map((item) => (
        <div key={item.key}>
          <MenuLink item={item} onNavigate={onNavigate} />
          {item.children.map((child) => (
            <MenuLink key={child.key} item={child} onNavigate={onNavigate} depth={1} />
          ))}
        </div>
      ))}
    </>
  );
}

/**
 * Phone menu as an accordion: a direction with sub-items shows a chevron and
 * keeps them folded; opening one folds the previous one, so the list stays
 * one screen tall. The label still navigates, only the chevron toggles.
 */
function MobileMenu({ items, onNavigate }: { items: NavItem[]; onNavigate: () => void }) {
  const pathname = usePathname();
  const { tx } = useLanguage();
  const [openKey, setOpenKey] = useState<string | null>(null);

  return (
    <>
      {items.map((item) => {
        const href = hrefFor(item);
        const expandable = item.children.length > 0;
        const open = openKey === item.key;
        return (
          <div key={item.key}>
            <div className="flex items-center">
              <div className="min-w-0 flex-1">
                {expandable ? (
                  // A direction with sub-items only opens its list; it never navigates.
                  <button
                    type="button"
                    onClick={() => setOpenKey(open ? null : item.key)}
                    className="focusable flex w-full items-center gap-3.5 rounded-xl px-4 py-3 text-left text-base text-ink transition-colors hover:bg-card-hover"
                  >
                    <Icon name={item.icon} className="h-5 w-5 shrink-0 text-muted" />
                    <span className="truncate">{tx(item.label)}</span>
                  </button>
                ) : (
                  <MenuLink item={item} onNavigate={onNavigate} />
                )}
              </div>
              {expandable && (
                <button
                  type="button"
                  aria-label={tx(item.label)}
                  aria-expanded={open}
                  onClick={() => setOpenKey(open ? null : item.key)}
                  className="focusable mr-1 shrink-0 rounded-xl p-3 text-muted hover:bg-card-hover"
                >
                  <ChevronDown className={`h-5 w-5 transition-transform duration-200 ${open ? "rotate-180" : ""}`} />
                </button>
              )}
            </div>
            {expandable && open && (
              <div className="ml-4 animate-fade-up border-l border-line pl-1" data-active={isActive(pathname, href)}>
                {item.children.map((child) => (
                  <MenuLink key={child.key} item={child} onNavigate={onNavigate} />
                ))}
              </div>
            )}
          </div>
        );
      })}
    </>
  );
}

export function AppHeader({
  items,
  loading,
  user,
}: {
  items: NavItem[];
  loading: boolean;
  user: UserOut | null;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [theme, toggleTheme] = useTheme();
  const { t, tx } = useLanguage();
  const inMiniApp = useIsMiniApp();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [queryText, setQueryText] = useState("");
  const searchRef = useRef<HTMLInputElement>(null);
  const userMenuRef = useRef<HTMLDivElement>(null);

  const statics = items.filter((i) => i.kind === "static");
  const categories = items.filter((i) => i.kind === "category");

  // Ctrl+K focuses search; Escape closes the user menu.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey && e.key.toLowerCase() === "k") {
        e.preventDefault();
        searchRef.current?.focus();
      }
      if (e.key === "Escape") setUserMenuOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (userMenuRef.current && !userMenuRef.current.contains(e.target as Node)) {
        setUserMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, []);

  useEffect(() => setMobileOpen(false), [pathname]);

  const submitSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const term = queryText.trim();
    if (term) {
      router.push(`/app/search?q=${encodeURIComponent(term)}`);
      setMobileOpen(false);
    }
  };


  return (
    <header className="sticky top-0 z-40 border-b border-line bg-bg/90 backdrop-blur-xl">
      <div className="mx-auto flex h-14 max-w-[1500px] items-center gap-4 px-4 sm:px-6  lg:h-[88px] lg:gap-4 xl:gap-10">
        <div className="flex shrink-0 items-center lg:mr-4 xl:mr-8 lg:flex-1 lg:basis-0">
          <Link href="/app" className="focusable flex shrink-0 items-center gap-2 rounded-xl" aria-label="UPscore">
            <Image src="/images/logo.png" alt="" width={36} height={36} className="h-9 w-9 object-contain" priority />
            <span className="text-xl font-extrabold tracking-tight text-ink">
              <span className="text-primary">UP</span>score
            </span>
          </Link>
        </div>

        <nav
          className="hidden shrink-0 items-center justify-center gap-1 lg:flex xl:gap-3"
          aria-label={t("nav.mainMenu")}
        >
          {loading ? (
            <div className="flex gap-2">
              {Array.from({ length: 5 }).map((_, i) => (
                <Skeleton key={i} className="h-9 w-28 rounded-lg" />
              ))}
            </div>
          ) : (
            <>
              {categories
                .filter((c) => !c.accent)
                .map((category) => {
                  const href = hrefFor(category);
                  return (
                    <Dropdown
                      key={category.key}
                      label={tx(category.label)}
                      href={category.children.length > 0 ? undefined : href}
                      active={isActive(pathname, href)}
                      hasMenu={category.children.length > 0}
                    >
                      {(close) => <MenuTree items={category.children} onNavigate={close} />}
                    </Dropdown>
                  );
                })}

              {/* Accented directions (Olimpiadalar) sit apart, after a divider. */}
              {categories.some((c) => c.accent) && (
                <span className="mx-1 h-6 w-px bg-line xl:mx-2" aria-hidden />
              )}
              {categories
                .filter((c) => c.accent)
                .map((category) => {
                  const href = hrefFor(category);
                  return (
                    <Dropdown
                      key={category.key}
                      label={tx(category.label)}
                      href={category.children.length > 0 ? undefined : href}
                      active={isActive(pathname, href)}
                      accent={category.accent}
                      icon={category.icon}
                      hasMenu={category.children.length > 0}
                    >
                      {(close) => <MenuTree items={category.children} onNavigate={close} />}
                    </Dropdown>
                  );
                })}
              <EducationPill active={pathname.startsWith("/education")} />
            </>
          )}
        </nav>

        <div className="flex flex-1 items-center justify-end gap-2 xl:gap-4">
          <form onSubmit={submitSearch} role="search" className="relative hidden xl:block">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
            <input
              ref={searchRef}
              value={queryText}
              onChange={(e) => setQueryText(e.target.value)}
              placeholder={t("search.placeholder")}
              aria-label={t("search.label")}
              className="focusable h-10 w-44 rounded-xl border border-line bg-card pl-9 pr-16 text-sm text-ink transition-all duration-200 placeholder:text-muted focus:w-64"
            />
            <kbd className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md border border-line px-1.5 py-0.5 text-[10px] text-muted">
              Ctrl K
            </kbd>
          </form>
          <Link
            href="/app/search"
            aria-label={t("search.label")}
            className="focusable hidden rounded-xl p-2.5 text-muted transition-colors hover:bg-card-hover hover:text-ink sm:block xl:hidden"
          >
            <Search className="h-[18px] w-[18px]" />
          </Link>

          <Link href="/app/premium" className="btn-gold hidden h-10 shrink-0 xl:inline-flex">
            <Crown className="h-4 w-4" />
            {t("premium")}
          </Link>

          {/* On phones these two live in the menu drawer instead, so the
              header row stays clear of the logo. */}
          <div className="hidden lg:block">
            <LanguageSwitcher />
          </div>

          <button
            type="button"
            onClick={toggleTheme}
            aria-label={theme === "dark" ? t("theme.toLight") : t("theme.toDark")}
            className="focusable hidden rounded-xl p-2.5 text-muted transition-colors hover:bg-card-hover hover:text-ink lg:block"
          >
            {theme === "dark" ? <Sun className="h-[18px] w-[18px]" /> : <Moon className="h-[18px] w-[18px]" />}
          </button>

          <NotificationBell />

          <div className="relative" ref={userMenuRef}>
            <button
              type="button"
              onClick={() => setUserMenuOpen((v) => !v)}
              aria-haspopup="menu"
              aria-expanded={userMenuOpen}
              aria-label={user?.name ? `${t("user.profile")}: ${user.name}` : t("user.profile")}
              className="focusable flex items-center rounded-full ring-2 ring-line transition hover:ring-primary"
            >
              <Avatar
                name={user?.name}
                src={user?.avatar_url}
                className="h-9 w-9 rounded-full lg:h-11 lg:w-11"
                textClassName="text-sm lg:text-base"
              />
            </button>

            {userMenuOpen && (
              <div
                role="menu"
                className="absolute right-0 top-full mt-2 w-56 animate-fade-up overflow-hidden rounded-2xl border border-line bg-card shadow-lift"
              >
                <div className="border-b border-line px-4 py-3">
                  <p className="truncate text-sm font-semibold text-ink">{user?.name ?? t("user.default")}</p>
                  <p className="mt-0.5 flex items-center gap-2 text-xs text-muted">
                    {t("user.points", { n: user?.points ?? 0 })}
                    <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${subscriptionOf(user).badge}`}>
                      {t(`plan.${subscriptionOf(user).key}`)}
                    </span>
                  </p>
                </div>
                {[
                  { href: "/app/profile", icon: User, label: t("user.profile") },
                  { href: "/education", icon: GraduationCap, label: "O'quv markazlari" },
                  { href: "/app/settings", icon: Settings, label: t("user.settings") },
                  ...(user?.role === "admin" || user?.role === "content_editor"
                    ? [{ href: "/admin", icon: Crown, label: t("user.admin") }]
                    : []),
                ].map(({ href, icon: IconComponent, label }) => (
                  <Link
                    key={href}
                    href={href}
                    role="menuitem"
                    onClick={() => setUserMenuOpen(false)}
                    className="flex items-center gap-2.5 px-4 py-2.5 text-sm text-muted hover:bg-card-hover hover:text-ink"
                  >
                    <IconComponent className="h-4 w-4" /> {label}
                  </Link>
                ))}
                {!inMiniApp && <button
                  type="button"
                  role="menuitem"
                  onClick={async () => {
                    await logout();
                    router.replace("/");
                  }}
                  className="flex w-full items-center gap-2.5 border-t border-line px-4 py-2.5 text-left text-sm text-muted hover:bg-card-hover hover:text-ink"
                >
                  <LogOut className="h-4 w-4" /> Chiqish
                </button>}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            aria-expanded={mobileOpen}
            aria-label="Menyu"
            className="focusable rounded-xl p-2.5 text-muted hover:bg-card-hover hover:text-ink lg:hidden"
          >
            <Menu className="h-5 w-5" />
          </button>
        </div>
      </div>

      <MobileDrawer
        open={mobileOpen}
        onClose={() => setMobileOpen(false)}
        homeHref="/app"
        footer={
          <Link href="/app/premium" onClick={() => setMobileOpen(false)} className="btn-gold h-12 w-full">
            <Crown className="h-4 w-4" />
            Premium olish
          </Link>
        }
      >
        <nav aria-label="Mobil menyu">
          {/* Theme and language: the controls that no longer fit in the phone header. */}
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
          <form onSubmit={submitSearch} role="search" className="relative mb-3">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
            <input
              value={queryText}
              onChange={(e) => setQueryText(e.target.value)}
              placeholder="Testlarni qidiring…"
              aria-label={t("search.label")}
              className="focusable h-11 w-full rounded-xl border border-line bg-card pl-9 pr-3 text-sm text-ink placeholder:text-muted"
            />
          </form>
          {/* Study centers: a highlighted card at the top of the phone menu. */}
          <Link
            href="/education"
            onClick={() => setMobileOpen(false)}
            className="focusable group relative mb-3 flex items-center gap-3.5 overflow-hidden rounded-2xl bg-gradient-to-r from-[#241670] via-[#2B3FD0] to-[#0165FE] p-4 text-white shadow-lg"
          >
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white/20"><GraduationCap className="h-6 w-6" aria-hidden /></span>
            <span className="min-w-0">
              <span className="flex items-center gap-2 font-extrabold">O&apos;quv markazlari <span className="rounded-full bg-[#FF4D6D] px-1.5 py-[1px] text-[9px] font-extrabold uppercase">Yangi</span></span>
              <span className="block text-xs text-white/75">Guruhlar, testlar, jonli imtihonlar</span>
            </span>
            <ChevronRight className="ml-auto h-5 w-5 shrink-0 transition-transform group-hover:translate-x-1" aria-hidden />
          </Link>
          {loading ? (
            <div className="space-y-2">
              {Array.from({ length: 6 }).map((_, i) => (
                <Skeleton key={i} className="h-10 w-full rounded-xl" />
              ))}
            </div>
          ) : (
            <MobileMenu
              items={items.filter((i) => !HIDDEN.has(i.slug ?? ""))}
              onNavigate={() => setMobileOpen(false)}
            />
          )}
        </nav>
      </MobileDrawer>
    </header>
  );
}
