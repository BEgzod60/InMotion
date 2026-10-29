"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronDown, ChevronRight, X } from "lucide-react";
import { Icon } from "@/components/ui/Icon";
import { Logo } from "@/components/layout/Logo";
import { Skeleton } from "@/components/ui/Skeleton";
import type { NavItem } from "@/types/catalog";
import type { UserOut } from "@/lib/studentApi";

/**
 * Every row below "Bosh sahifa" comes from /catalog/navigation, so an
 * admin adding a category or a language changes this menu with no deploy.
 * `kind` decides the route shape — the taxonomy itself is never hardcoded.
 */
export function hrefFor(item: NavItem): string {
  switch (item.kind) {
    case "category":
      return `/app/category/${item.slug}`;
    case "language":
      return `/app/language/${item.slug}`;
    default:
      return item.slug === "app" ? "/app" : `/app/${item.slug}`;
  }
}

function NavRow({
  item,
  depth = 0,
  onNavigate,
}: {
  item: NavItem;
  depth?: number;
  onNavigate?: () => void;
}) {
  const pathname = usePathname();
  const href = hrefFor(item);
  const active = pathname === href;
  const hasChildren = item.children.length > 0;
  const childActive = item.children.some((child) => pathname === hrefFor(child));
  const [open, setOpen] = useState(childActive);

  return (
    <li>
      <div className="flex items-center">
        <Link
          href={href}
          onClick={onNavigate}
          aria-current={active ? "page" : undefined}
          className={`focusable group flex min-w-0 flex-1 items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition-colors ${
            active
              ? "bg-primary font-semibold text-on-primary"
              : "text-muted hover:bg-card-hover hover:text-ink"
          }`}
          style={depth ? { paddingLeft: `${12 + depth * 14}px` } : undefined}
        >
          <Icon name={item.icon} className="h-[18px] w-[18px] shrink-0" />
          <span className="truncate">{item.label}</span>
          {item.badge && (
            <span className="ml-auto shrink-0 rounded-md bg-card-hover px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-muted">
              {item.badge}
            </span>
          )}
        </Link>
        {hasChildren && (
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            aria-expanded={open}
            aria-label={`${item.label} bo'limini ${open ? "yopish" : "ochish"}`}
            className="focusable ml-0.5 rounded-lg p-1.5 text-muted hover:bg-card-hover hover:text-ink"
          >
            {open ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
          </button>
        )}
      </div>
      {hasChildren && open && (
        <ul className="mt-0.5 space-y-0.5">
          {item.children.map((child) => (
            <NavRow key={child.key} item={child} depth={depth + 1} onNavigate={onNavigate} />
          ))}
        </ul>
      )}
    </li>
  );
}

export function Sidebar({
  items,
  loading,
  user,
  open,
  onClose,
}: {
  items: NavItem[];
  loading: boolean;
  user: UserOut | null;
  open: boolean;
  onClose: () => void;
}) {
  return (
    <>
      {/* Mobile scrim — the drawer covers the content, so the page behind it
          must not stay clickable. */}
      {open && (
        <div
          className="fixed inset-0 z-40 bg-black/60 backdrop-blur-sm lg:hidden"
          onClick={onClose}
          aria-hidden
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-[260px] flex-col border-r border-line bg-sidebar transition-transform duration-300 lg:translate-x-0 ${
          open ? "translate-x-0" : "-translate-x-full"
        }`}
        aria-label="Asosiy navigatsiya"
      >
        <div className="flex h-16 shrink-0 items-center justify-between px-4">
          <Logo />
          <button
            type="button"
            onClick={onClose}
            className="focusable rounded-lg p-2 text-muted hover:bg-card-hover hover:text-ink lg:hidden"
            aria-label="Menyuni yopish"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="min-h-0 flex-1 overflow-y-auto px-3 pb-4">
          {loading ? (
            <div className="space-y-2 pt-2">
              {Array.from({ length: 10 }).map((_, i) => (
                <Skeleton key={i} className="h-9 w-full rounded-xl" />
              ))}
            </div>
          ) : (
            <ul className="space-y-0.5">
              {items.map((item) => (
                <NavRow key={item.key} item={item} onNavigate={onClose} />
              ))}
            </ul>
          )}
        </nav>

        <div className="shrink-0 border-t border-line p-3">
          <Link
            href="/app/settings"
            onClick={onClose}
            className="focusable flex items-center gap-3 rounded-xl bg-card px-3 py-2.5 transition-colors hover:bg-card-hover"
          >
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary text-sm font-bold text-on-primary">
              {(user?.name ?? "U").charAt(0).toUpperCase()}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-semibold text-ink">
                {user?.name ?? "Foydalanuvchi"}
              </span>
              <span className="block text-xs text-muted">
                {user?.role === "admin"
                  ? "Administrator"
                  : user?.role === "content_editor"
                    ? "Kontent muharriri"
                    : "O'quvchi"}
              </span>
            </span>
            <ChevronRight className="h-4 w-4 shrink-0 text-muted" />
          </Link>
        </div>
      </aside>
    </>
  );
}
