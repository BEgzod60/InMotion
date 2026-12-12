"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { translateContent } from "@/lib/i18n/content";
import { message, type Lang, type MessageKey } from "@/lib/i18n/messages";

const STORAGE_KEY = "inmotion_lang";

interface LanguageContextValue {
  lang: Lang;
  /** BCP-47 locale for dates and numbers. */
  locale: string;
  setLang: (lang: Lang) => void;
  /** Looks a text up in the current language; `{name}` placeholders are filled from `vars`. */
  t: (key: MessageKey, vars?: Record<string, string | number>) => string;
  /** Translates a name stored in the database (direction, subject, topics); unknown text stays as is. */
  tx: (text: string | null | undefined) => string;
}

const LanguageContext = createContext<LanguageContextValue | null>(null);

const isLang = (value: string | null): value is Lang => value === "uz" || value === "en" || value === "ru";

/** Keeps the chosen language per browser; Uzbek is the default. */
export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLangState] = useState<Lang>("uz");

  useEffect(() => {
    try {
      const stored = window.localStorage.getItem(STORAGE_KEY);
      if (isLang(stored)) setLangState(stored);
    } catch {
      // storage blocked: stay on the default
    }
  }, []);

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  const setLang = useCallback((next: Lang) => {
    setLangState(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // private mode: the choice still applies for this session
    }
  }, []);

  const value = useMemo<LanguageContextValue>(
    () => ({
      lang,
      locale: lang === "uz" ? "uz-UZ" : lang === "ru" ? "ru-RU" : "en-GB",
      setLang,
      t: (key, vars) => {
        const text = message(lang, key);
        return vars ? text.replace(/\{(\w+)\}/g, (_, name) => String(vars[name] ?? `{${name}}`)) : text;
      },
      tx: (text) => translateContent(lang, text ?? ""),
    }),
    [lang, setLang],
  );

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export function useLanguage(): LanguageContextValue {
  const ctx = useContext(LanguageContext);
  if (!ctx) throw new Error("useLanguage must be used inside <LanguageProvider>");
  return ctx;
}
