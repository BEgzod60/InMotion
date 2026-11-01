"use client";

import { useCallback, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronDown, Menu, Moon, Search, Sun, X } from "lucide-react";
import { BottomSheet } from "@/components/ui/BottomSheet";
import { useTheme } from "@/lib/hooks/useTheme";

const NAV = [
  { href: "/", label: "Bosh sahifa" },
  { href: "/app/tests", label: "Imtihonlar", hasMenu: true },
  { href: "/about", label: "Biz haqimizda" },
  { href: "/#narxlar", label: "Narxlar" },
  { href: "/#blog", label: "Blog" },
];

export function SiteHeader({ onSignIn }: { onSignIn: () => void }) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [theme, toggleTheme] = useTheme();
  const pathname = usePathname();
  const closeMobile = useCallback(() => setMobileOpen(false), []);

  return (
    <>
    <header className="sticky top-0 z-40 border-b border-line bg-bg/90 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-[1320px] items-center gap-4 px-4 sm:px-6">
        <div className="flex flex-1 items-center">
          <Link href="/" className="focusable flex shrink-0 items-center gap-2 rounded-xl">
            <Image
              src="/images/logo.png"
              alt=""
              width={36}
              height={36}
              className="h-9 w-9 object-contain"
              priority
            />
            <span className="text-xl font-extrabold tracking-tight text-ink">
              <span className="text-primary">UP</span>score
            </span>
          </Link>
        </div>

        <nav className="hidden items-center justify-center gap-1 lg:flex" aria-label="Asosiy menyu">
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
                  item.href === pathname
                    ? "text-primary after:scale-x-100"
                    : "text-muted after:scale-x-0 hover:text-ink hover:after:scale-x-100"
                }`}
            >
              {item.label}
              {item.hasMenu && <ChevronDown className="h-3.5 w-3.5" aria-hidden />}
            </Link>
          ))}
        </nav>

        <div className="flex flex-1 items-center justify-end gap-2">
          <Link
            href="/search"
            aria-label="Qidirish"
            className="focusable hidden rounded-xl p-2.5 text-muted transition-colors hover:bg-card-hover hover:text-ink sm:block"
          >
            <Search className="h-[18px] w-[18px]" />
          </Link>

          <button
            type="button"
            onClick={toggleTheme}
            aria-label={theme === "dark" ? "Yorug' rejimga o'tish" : "Qorong'i rejimga o'tish"}
            className="focusable rounded-xl p-2.5 text-muted transition-colors hover:bg-card-hover hover:text-ink"
          >
            {theme === "dark" ? <Sun className="h-[18px] w-[18px]" /> : <Moon className="h-[18px] w-[18px]" />}
          </button>

          <span className="hidden items-center gap-1.5 rounded-xl border border-line px-3 py-2 text-sm font-medium text-ink sm:flex">
            <span aria-hidden>🇺🇿</span> UZ
          </span>

          <button type="button" onClick={onSignIn} className="btn-primary focusable h-10 px-4">
            Kirish
          </button>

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

    </header>

    {/* Outside the header: its backdrop-filter would capture `fixed`. */}
    <BottomSheet open={mobileOpen} onClose={closeMobile} title="Menyu">
      <ul className="flex flex-col">
        {NAV.map((item) => (
          <li key={item.label}>
            <Link
              href={item.href}
              onClick={closeMobile}
              className={`focusable block rounded-xl px-4 py-3.5 text-base font-medium hover:bg-card-hover ${
                item.href === pathname ? "text-primary" : "text-ink"
              }`}
            >
              {item.label}
            </Link>
          </li>
        ))}
      </ul>
      <button
        type="button"
        onClick={() => {
          closeMobile();
          onSignIn();
        }}
        className="btn-primary focusable mt-3 h-12 w-full text-base"
      >
        Kirish
      </button>
    </BottomSheet>
    </>
  );
}
