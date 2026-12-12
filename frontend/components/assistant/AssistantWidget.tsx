"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowRight, Maximize2, Minimize2, RotateCcw, Send, Sparkles, X } from "lucide-react";

import { useLanguage } from "@/components/providers/LanguageProvider";
import { AssistantMarkdown } from "@/components/assistant/AssistantMarkdown";
import { assistantChat, AssistantError, type AssistantLink } from "@/lib/assistantApi";
import { api } from "@/lib/authClient";
import type { UserOut } from "@/lib/studentApi";

/**
 * InMotion AI — the floating help assistant.
 *
 * Mounted once in the root layout, so the conversation survives page
 * navigation. It only knows what the backend tells it: answers arrive from
 * /assistant/chat and every "open this page" button is a route the server
 * picked from its whitelist.
 */

type Lang = "uz" | "ru" | "en";

interface Message {
  id: string;
  role: "user" | "assistant";
  content: string;
  links?: AssistantLink[];
}

const STRINGS: Record<Lang, Record<string, string>> = {
  uz: {
    open: "InMotion AI yordamchi",
    title: "InMotion Assistant",
    status: "Online • Sizga yordam berishga tayyor",
    greeting:
      "Salom! Men InMotion AI yordamchisiman. Platformadan foydalanish, testlar, o'quv markazlari yoki boshqa imkoniyatlar haqida savollaringizga javob beraman. Sizga qanday yordam bera olaman?",
    placeholder: "Savolingizni yozing…",
    quick: "Tayyor savollar",
    newChat: "Yangi suhbat",
    close: "Yopish",
    minimize: "Kichraytirish",
    expand: "Kattalashtirish",
    typing: "Yozmoqda…",
    hint: "Enter — yuborish • Shift + Enter — yangi qator",
    error: "Javobni olib bo'lmadi. Internetni tekshirib, qayta urinib ko'ring.",
    rate: "Juda ko'p savol yuborildi. Bir daqiqadan so'ng qayta urinib ko'ring.",
  },
  ru: {
    open: "ИИ-помощник InMotion",
    title: "InMotion Assistant",
    status: "Онлайн • Готов помочь",
    greeting:
      "Здравствуйте! Я ИИ-помощник InMotion. Отвечу на вопросы о платформе, тестах, учебных центрах и других возможностях. Чем могу помочь?",
    placeholder: "Напишите вопрос…",
    quick: "Готовые вопросы",
    newChat: "Новый диалог",
    close: "Закрыть",
    minimize: "Свернуть",
    expand: "Развернуть",
    typing: "Печатает…",
    hint: "Enter — отправить • Shift + Enter — новая строка",
    error: "Не удалось получить ответ. Проверьте интернет и попробуйте снова.",
    rate: "Слишком много вопросов. Попробуйте через минуту.",
  },
  en: {
    open: "InMotion AI assistant",
    title: "InMotion Assistant",
    status: "Online • Ready to help",
    greeting:
      "Hello! I am the InMotion AI assistant. Ask me about using the platform, tests, study centers or other features. How can I help you?",
    placeholder: "Type your question…",
    quick: "Quick questions",
    newChat: "New chat",
    close: "Close",
    minimize: "Minimize",
    expand: "Expand",
    typing: "Typing…",
    hint: "Enter to send • Shift + Enter for a new line",
    error: "Could not get an answer. Check your connection and try again.",
    rate: "Too many questions. Try again in a minute.",
  },
};

const QUICK_UZ = [
  "InMotion nima?",
  "Saytdan qanday foydalanaman?",
  "Qanday qilib test ishlayman?",
  "Test natijalarimni qayerdan ko'raman?",
  "Profilimni qanday sozlayman?",
  "Ta'lim markazlari qanday ishlaydi?",
];

const QUICK_STAFF_UZ = [
  "O'qituvchi sifatida qanday test yarataman?",
  "Ta'lim markazini qanday qo'shaman?",
  "AI yordamida test qanday yaratiladi?",
];

const QUICK_RU = [
  "Что такое InMotion?",
  "Как пользоваться сайтом?",
  "Как пройти тест?",
  "Где посмотреть результаты?",
  "Как настроить профиль?",
  "Как работают учебные центры?",
];

const QUICK_STAFF_RU = [
  "Как создать тест учителю?",
  "Как добавить учебный центр?",
  "Как создать тест с помощью ИИ?",
];

const QUICK_EN = [
  "What is InMotion?",
  "How do I use the site?",
  "How do I take a test?",
  "Where can I see my results?",
  "How do I set up my profile?",
  "How do study centers work?",
];

const QUICK_STAFF_EN = [
  "How do I create a test as a teacher?",
  "How do I add a study center?",
  "How do I create a test with AI?",
];

const STAFF_ROLES = new Set(["teacher", "admin", "content_editor", "owner"]);

let idSeed = 0;
const nextId = () => `m${++idSeed}`;

export function AssistantWidget() {
  const { lang } = useLanguage();
  const pathname = usePathname();
  const copy = STRINGS[lang] ?? STRINGS.uz;
  // The exam screen is the one place a floating button must not sit over the
  // answer sheet or the submit bar.
  const onExamScreen = pathname?.includes("/exam/") ?? false;

  const [open, setOpen] = useState(false);
  const [minimized, setMinimized] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [role, setRole] = useState<string | null>(null);

  const inputRef = useRef<HTMLTextAreaElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  // Bumped by "new chat", so an answer that arrives after a reset is dropped
  // instead of landing in the fresh conversation.
  const turn = useRef(0);

  const quick = useMemo(() => {
    const base = lang === "ru" ? QUICK_RU : lang === "en" ? QUICK_EN : QUICK_UZ;
    const staff =
      lang === "ru" ? QUICK_STAFF_RU : lang === "en" ? QUICK_STAFF_EN : QUICK_STAFF_UZ;
    // A student never sees center/teacher starters, so the widget never
    // offers work that role cannot do.
    return STAFF_ROLES.has(role ?? "") ? [...base, ...staff] : base;
  }, [lang, role]);

  // The widget is on every page, so the role is only read when the chat is
  // opened. Re-reading on each open keeps it right after a sign-in.
  useEffect(() => {
    if (!open) return;
    let alive = true;
    api<UserOut>("/users/me")
      .then((user) => alive && setRole(user.role))
      .catch(() => alive && setRole("guest"));
    return () => {
      alive = false;
    };
  }, [open]);

  // Opening for the first time drops in the greeting.
  useEffect(() => {
    if (!open) return;
    setMessages((prev) =>
      prev.length > 0 ? prev : [{ id: nextId(), role: "assistant", content: copy.greeting }],
    );
  }, [open, copy.greeting]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  useEffect(() => {
    if (!open || minimized) return;
    if (window.matchMedia("(min-width: 640px)").matches) inputRef.current?.focus();
  }, [open, minimized]);

  useEffect(() => {
    const el = listRef.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
  }, [messages, busy, minimized]);

  const send = useCallback(
    async (raw: string) => {
      const text = raw.trim();
      if (!text || busy) return;

      const history = messages
        .filter((message) => message.content)
        .slice(-8)
        .map((message) => ({ role: message.role, content: message.content }));

      const myTurn = ++turn.current;
      setMessages((prev) => [...prev, { id: nextId(), role: "user", content: text }]);
      setInput("");
      setError(null);
      setBusy(true);
      setMinimized(false);

      try {
        const reply = await assistantChat(text, history, lang);
        if (turn.current !== myTurn) return;
        setMessages((prev) => [
          ...prev,
          { id: nextId(), role: "assistant", content: reply.reply, links: reply.links },
        ]);
      } catch (err) {
        if (turn.current !== myTurn) return;
        const isRate = err instanceof AssistantError && err.status === 429;
        setError(isRate ? copy.rate : copy.error);
      } finally {
        if (turn.current === myTurn) {
          setBusy(false);
          inputRef.current?.focus();
        }
      }
    },
    [busy, messages, lang, copy.error, copy.rate],
  );

  const reset = () => {
    turn.current += 1;
    setMessages([{ id: nextId(), role: "assistant", content: copy.greeting }]);
    setError(null);
    setInput("");
    setBusy(false);
  };

  if (onExamScreen) return null;

  return (
    <div className="fixed bottom-[calc(72px+env(safe-area-inset-bottom))] right-3 z-50 flex flex-col items-end gap-2 sm:bottom-6 sm:right-6 print:hidden">
      {open && (
        <section
          role="dialog"
          aria-label={copy.title}
          className={`edu-pop flex w-[calc(100vw-1.5rem)] max-w-[392px] flex-col overflow-hidden rounded-[26px] border border-line bg-card shadow-[0_30px_80px_-28px_rgba(59,7,100,0.6)] ${
            minimized ? "h-auto" : "h-[min(78dvh,600px)]"
          }`}
        >
          {/* ---- header ---- */}
          <div className="relative overflow-hidden bg-[linear-gradient(135deg,#1E3A8A_0%,#5B21B6_52%,#EC4899_100%)] px-3.5 pb-3 pt-3 text-white">
            <span
              aria-hidden
              className="pointer-events-none absolute -right-6 -top-10 h-28 w-28 rounded-full bg-white/15 blur-2xl"
            />
            <div className="relative flex items-center gap-2.5">
              <span className="relative grid h-9 w-9 shrink-0 place-items-center rounded-[13px] bg-white/15 text-[13px] font-black tracking-tight ring-1 ring-white/35">
                IM
                <Sparkles
                  className="absolute -right-1.5 -top-1.5 h-3.5 w-3.5 text-[#FDE68A]"
                  aria-hidden
                />
              </span>
              <div className="min-w-0">
                <p className="truncate text-sm font-bold leading-tight">{copy.title}</p>
                <p className="mt-0.5 flex items-center gap-1 text-[10.5px] text-white/85">
                  <span className="relative flex h-1.5 w-1.5">
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-300/80" />
                    <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-emerald-300" />
                  </span>
                  <span className="truncate">{copy.status}</span>
                </p>
              </div>
              <div className="ml-auto flex items-center gap-0.5">
                <button
                  type="button"
                  onClick={reset}
                  aria-label={copy.newChat}
                  title={copy.newChat}
                  className="focusable grid h-7 w-7 place-items-center rounded-lg text-white/80 transition hover:bg-white/15 hover:text-white"
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden />
                </button>
                <button
                  type="button"
                  onClick={() => setMinimized((value) => !value)}
                  aria-label={minimized ? copy.expand : copy.minimize}
                  title={minimized ? copy.expand : copy.minimize}
                  className="focusable grid h-7 w-7 place-items-center rounded-lg text-white/80 transition hover:bg-white/15 hover:text-white"
                >
                  {minimized ? (
                    <Maximize2 className="h-3.5 w-3.5" aria-hidden />
                  ) : (
                    <Minimize2 className="h-3.5 w-3.5" aria-hidden />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label={copy.close}
                  title={copy.close}
                  className="focusable grid h-7 w-7 place-items-center rounded-lg text-white/80 transition hover:bg-white/15 hover:text-white"
                >
                  <X className="h-4 w-4" aria-hidden />
                </button>
              </div>
            </div>
          </div>

          {!minimized && (
            <>
              {/* ---- messages ---- */}
              <div
                ref={listRef}
                aria-live="polite"
                className="flex-1 space-y-3 overflow-y-auto bg-[radial-gradient(600px_220px_at_100%_0%,rgba(236,72,153,0.07),transparent_70%)] px-3.5 py-3"
              >
                {messages.map((message) =>
                  message.role === "assistant" ? (
                    <div key={message.id} className="flex items-start gap-2">
                      <span className="mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-lg bg-[linear-gradient(135deg,#5B21B6,#EC4899)] text-[9px] font-black text-white">
                        IM
                      </span>
                      <div className="min-w-0 max-w-[86%] rounded-2xl rounded-tl-md border border-line bg-bg px-3 py-2 shadow-sm">
                        <AssistantMarkdown text={message.content} />
                        {message.links && message.links.length > 0 && (
                          <div className="mt-2 flex flex-wrap gap-1.5">
                            {message.links.map((link) => (
                              <Link
                                key={link.href}
                                href={link.href}
                                onClick={() => setOpen(false)}
                                className="focusable inline-flex items-center gap-1 rounded-xl border border-primary/25 bg-primary-tint px-2.5 py-1.5 text-[11px] font-semibold text-primary transition hover:border-primary/45 hover:bg-primary/10"
                              >
                                {link.label}
                                <ArrowRight className="h-3 w-3" aria-hidden />
                              </Link>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  ) : (
                    <div key={message.id} className="flex justify-end">
                      <p className="max-w-[84%] whitespace-pre-wrap break-words rounded-2xl rounded-br-md bg-[linear-gradient(135deg,#5B21B6,#EC4899)] px-3 py-2 text-[13.5px] leading-relaxed text-white shadow-[0_10px_24px_-14px_rgba(91,33,182,0.9)]">
                        {message.content}
                      </p>
                    </div>
                  ),
                )}

                {busy && (
                  <div className="flex items-start gap-2">
                    <span className="mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-lg bg-[linear-gradient(135deg,#5B21B6,#EC4899)] text-[9px] font-black text-white">
                      IM
                    </span>
                    <div className="flex items-center gap-1 rounded-2xl rounded-tl-md border border-line bg-bg px-3 py-2.5">
                      <span className="sr-only">{copy.typing}</span>
                      {[0, 1, 2].map((dot) => (
                        <span
                          key={dot}
                          className="h-1.5 w-1.5 animate-dot-blink rounded-full bg-primary"
                          style={{ animationDelay: `${dot * 0.18}s` }}
                        />
                      ))}
                    </div>
                  </div>
                )}

                {error && (
                  <p className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-[12px] text-rose-600 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
                    {error}
                  </p>
                )}

                {messages.length <= 1 && !busy && (
                  <div className="pt-1">
                    <p className="mb-1.5 text-[10px] font-bold uppercase tracking-[0.16em] text-muted">
                      {copy.quick}
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {quick.map((question) => (
                        <button
                          key={question}
                          type="button"
                          onClick={() => void send(question)}
                          className="focusable rounded-xl border border-line bg-card px-2.5 py-1.5 text-left text-[11.5px] font-medium text-ink/80 transition hover:border-primary/40 hover:bg-primary-tint hover:text-primary"
                        >
                          {question}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* ---- input ---- */}
              <div className="border-t border-line bg-card p-2.5">
                <div className="flex items-end gap-1.5">
                  <textarea
                    ref={inputRef}
                    value={input}
                    onChange={(event) => setInput(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
                        event.preventDefault();
                        void send(input);
                      }
                    }}
                    rows={1}
                    maxLength={1500}
                    placeholder={copy.placeholder}
                    aria-label={copy.placeholder}
                    className="focusable max-h-24 min-h-[42px] flex-1 resize-none rounded-2xl border border-line bg-bg px-3 py-2.5 text-[13.5px] text-ink placeholder:text-muted/70"
                  />
                  <button
                    type="button"
                    onClick={() => void send(input)}
                    disabled={busy || input.trim().length === 0}
                    aria-label={copy.placeholder}
                    className="focusable grid h-[42px] w-[42px] shrink-0 place-items-center rounded-2xl bg-[linear-gradient(135deg,#5B21B6,#EC4899)] text-white shadow-[0_10px_22px_-12px_rgba(236,72,153,0.9)] transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    <Send className="h-4 w-4" aria-hidden />
                  </button>
                </div>
                <p className="mt-1 hidden text-center text-[10px] text-muted sm:block">{copy.hint}</p>
              </div>
            </>
          )}
        </section>
      )}

      {/* ---- the floating device ---- */}
      {!open && (
        <div className="flex items-end gap-2">
          <span className="mb-4 hidden rounded-full border border-line bg-card/95 px-2.5 py-1 text-[11px] font-semibold text-muted shadow-sm sm:block">
            Ask InMotion AI
          </span>
          <button
            type="button"
            onClick={() => setOpen(true)}
            aria-label={copy.open}
            title={copy.open}
            className="focusable group relative h-[62px] w-[50px] rounded-[18px] bg-[linear-gradient(150deg,#60A5FA_0%,#7C3AED_52%,#EC4899_100%)] p-[1.5px] shadow-[0_16px_38px_-12px_rgba(124,58,237,0.85)] transition-transform duration-300 hover:-translate-y-1 hover:scale-[1.04] active:scale-95"
          >
            <span
              aria-hidden
              className="pointer-events-none absolute -inset-2 rounded-[26px] bg-[radial-gradient(circle_at_60%_40%,rgba(236,72,153,0.55),rgba(124,58,237,0.35)_45%,transparent_72%)] blur-lg animate-glow-pulse"
            />
            <span className="relative flex h-full w-full flex-col items-center justify-center gap-1 rounded-[16.5px] bg-[linear-gradient(160deg,#170B2B_0%,#2B1050_60%,#3B0A46_100%)]">
              <span aria-hidden className="absolute top-1.5 h-1 w-5 rounded-full bg-white/20" />
              <span className="text-[15px] font-black tracking-tight text-white">IM</span>
              <Sparkles className="h-3 w-3 text-[#FDE68A]" aria-hidden />
              <span className="absolute bottom-1 flex items-center gap-1 text-[8px] font-bold uppercase tracking-[0.18em] text-white/60">
                <span className="h-1 w-1 animate-pulse rounded-full bg-emerald-400" />
                AI
              </span>
            </span>
          </button>
        </div>
      )}
    </div>
  );
}
