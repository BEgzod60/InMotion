"use client";

import { useLanguage } from "@/components/providers/LanguageProvider";
import { useEffect, useState } from "react";
import { Bell, Send } from "lucide-react";
import { isMiniApp } from "@/lib/telegram";

/** Pointer to the Telegram bot — same handle the footer and FAQ use. */
export function TelegramCard() {
  const { t } = useLanguage();
  // Inside the Telegram Mini App the visitor is already in Telegram.
  const [inTelegram, setInTelegram] = useState(false);
  useEffect(() => setInTelegram(isMiniApp()), []);
  if (inTelegram) return null;

  return (
    <section className="relative isolate flex flex-col justify-between overflow-hidden rounded-2xl bg-gradient-to-br from-[#EC4899] via-[#C084FC] to-[#8B5CF6] p-4 text-white shadow-[0_24px_70px_-28px_rgba(91,108,246,0.75)]">
      <div className="absolute -right-10 -top-14 -z-10 h-56 w-56 rounded-full bg-white/20 blur-3xl" aria-hidden />
      <div className="absolute -bottom-20 -left-10 -z-10 h-56 w-56 rounded-full bg-[#22D3EE]/30 blur-3xl" aria-hidden />
      <div>
        <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/20 sm:h-12 sm:w-12 sm:rounded-2xl backdrop-blur">
          <Send className="h-6 w-6" aria-hidden />
        </span>
        <h2 className="mt-3 text-lg font-bold sm:mt-4 sm:text-xl">{t("tg.title")}</h2>
        <p className="mt-2 max-w-sm text-sm leading-relaxed text-white/85">
          {t("tg.body")}
        </p>
      </div>
      <a
        href="https://t.me/InMotione_bot"
        target="_blank"
        rel="noopener noreferrer"
        className="btn focusable mt-4 h-10 sm:mt-6 sm:h-11 w-fit gap-2 bg-white px-5 text-[#A21CAF] shadow-lift hover:-translate-y-0.5 hover:bg-white/95"
      >
        <Bell className="h-4 w-4" aria-hidden />
        @InMotione_bot
      </a>
    </section>
  );
}
