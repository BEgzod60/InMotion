"use client";

import { useEffect, useRef, useState } from "react";
import { Check, ChevronDown } from "lucide-react";
import { useLanguage } from "@/components/providers/LanguageProvider";
import { LANGS } from "@/lib/i18n/messages";

/** "🇺🇿 UZ" button that opens a list of the three interface languages. */
export function LanguageSwitcher() {
  const { lang, setLang, t } = useLanguage();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const current = LANGS.find((l) => l.code === lang) ?? LANGS[0];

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
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={t("lang.title")}
        className="focusable flex h-10 items-center gap-1.5 rounded-xl border border-line px-2.5 text-sm font-semibold text-ink transition-colors hover:bg-card-hover sm:px-3"
      >
        <span aria-hidden>{current.flag}</span>
        {current.short}
        <ChevronDown className={`h-3.5 w-3.5 text-muted transition-transform ${open ? "rotate-180" : ""}`} />
      </button>

      {open && (
        <ul
          role="listbox"
          aria-label={t("lang.title")}
          className="absolute right-0 top-full z-50 mt-2 w-44 animate-fade-up overflow-hidden rounded-2xl border border-line bg-card p-1.5 shadow-lift"
        >
          {LANGS.map((item) => (
            <li key={item.code} role="option" aria-selected={item.code === lang}>
              <button
                type="button"
                onClick={() => {
                  setLang(item.code);
                  setOpen(false);
                }}
                className="focusable flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-medium text-ink hover:bg-card-hover"
              >
                <span aria-hidden className="text-lg">{item.flag}</span>
                <span className="flex-1">{item.name}</span>
                {item.code === lang && <Check className="h-4 w-4 text-primary" aria-hidden />}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
