import { Bell, Send } from "lucide-react";

/** Pointer to the Telegram bot — same handle the footer and FAQ use. */
export function TelegramCard() {
  return (
    <section className="relative isolate flex flex-col justify-between overflow-hidden rounded-3xl bg-gradient-to-br from-[#3B82F6] via-[#5B6CF6] to-[#8B5CF6] p-6 text-white shadow-[0_24px_70px_-28px_rgba(91,108,246,0.75)]">
      <div className="absolute -right-10 -top-14 -z-10 h-56 w-56 rounded-full bg-white/20 blur-3xl" aria-hidden />
      <div className="absolute -bottom-20 -left-10 -z-10 h-56 w-56 rounded-full bg-[#22D3EE]/30 blur-3xl" aria-hidden />
      <div>
        <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white/20 backdrop-blur">
          <Send className="h-6 w-6" aria-hidden />
        </span>
        <h2 className="mt-4 text-xl font-bold">Telegram botga ulaning</h2>
        <p className="mt-2 max-w-sm text-sm leading-relaxed text-white/85">
          Natijalar, yangi testlar va eslatmalarni to&apos;g&apos;ridan-to&apos;g&apos;ri Telegramda oling.
        </p>
      </div>
      <a
        href="https://t.me/UPscoree_bot"
        target="_blank"
        rel="noopener noreferrer"
        className="btn focusable mt-6 h-11 w-fit gap-2 bg-white px-5 text-[#3B4FD8] shadow-lift hover:-translate-y-0.5 hover:bg-white/95"
      >
        <Bell className="h-4 w-4" aria-hidden />
        @UPscoree_bot
      </a>
    </section>
  );
}
