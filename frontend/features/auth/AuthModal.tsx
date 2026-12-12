"use client";

import { useLanguage } from "@/components/providers/LanguageProvider";
import type { MessageKey } from "@/lib/i18n/messages";
import { useCallback, useEffect, useRef, useState } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { ExternalLink, Loader2, X } from "lucide-react";
import {
  claimTelegramDeepLink,
  demoAccounts,
  demoLogin,
  type DemoAccount,
  providers,
  startGoogle,
  startTelegramDeepLink,
  type AuthProviders,
} from "@/lib/authClient";

const ERROR_KEYS: Record<string, MessageKey> = {
  google_not_configured: "auth.err.googleNotConfigured",
  google_denied: "auth.err.googleDenied",
  google_failed: "auth.err.googleFailed",
  invalid_state: "auth.err.invalidState",
  telegram_failed: "auth.err.telegramFailed",
};

const POLL_INTERVAL_MS = 2000;
// Must match the overlay-out / modal-out durations in tailwind.config.ts.
const EXIT_MS = 220;

type TelegramState =
  | { phase: "idle" }
  | { phase: "starting" }
  | { phase: "waiting"; link: string }
  | { phase: "error"; message: string };

/**
 * The only sign-in surface in the product. Registration is not a separate
 * step: the first time an identity arrives, the backend creates the user.
 */
export function AuthModal({
  open,
  onClose,
  next = "/app",
  initialError,
}: {
  open: boolean;
  onClose: () => void;
  next?: string;
  initialError?: string | null;
}) {
  const { t } = useLanguage();
  const router = useRouter();
  const [available, setAvailable] = useState<AuthProviders | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [telegram, setTelegram] = useState<TelegramState>({ phase: "idle" });
  const [demos, setDemos] = useState<DemoAccount[]>([]);
  const [demoBusy, setDemoBusy] = useState<DemoAccount["role"] | null>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const widgetSlot = useRef<HTMLDivElement>(null);
  // `open` flips to false the moment the visitor clicks X; `mounted` stays
  // true for one more animation so the dialog can play its exit.
  const [mounted, setMounted] = useState(open);

  useEffect(() => {
    if (initialError) setError(t(ERROR_KEYS[initialError] ?? "auth.err.generic"));
  }, [initialError, t]);

  useEffect(() => {
    if (!open) return;
    demoAccounts().then(setDemos).catch(() => setDemos([]));
    providers()
      .then(setAvailable)
      .catch(() =>
        setAvailable({
          google: false,
          telegram: false,
          telegram_bot: null,
          telegram_mode: "deeplink",
        })
      );
  }, [open]);

  // Reset the Telegram sub-flow whenever the modal is dismissed, so
  // reopening it does not resume a stale request.
  useEffect(() => {
    if (!open) setTelegram({ phase: "idle" });
  }, [open]);

  // Escape closes, focus moves in, and the page behind stops scrolling.
  useEffect(() => {
    if (!open) return;
    const previouslyFocused = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();

    const { overflow } = document.body.style;
    document.body.style.overflow = "hidden";

    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") {
        onClose();
        return;
      }
      if (e.key !== "Tab" || !dialogRef.current) return;
      const focusables = dialogRef.current.querySelectorAll<HTMLElement>(
        'button, [href], input, select, textarea, iframe, [tabindex]:not([tabindex="-1"])'
      );
      if (focusables.length === 0) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    }

    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
      previouslyFocused?.focus();
    };
  }, [open, onClose]);

  // --- Telegram: bot deep link (works without a BotFather domain) ---

  const beginTelegram = useCallback(async () => {
    setError(null);
    setTelegram({ phase: "starting" });
    try {
      const request = await startTelegramDeepLink(next);
      // Opened before the await chain continues so the click is still what
      // the browser sees as the user gesture.
      window.open(request.deep_link, "_blank", "noopener,noreferrer");
      setTelegram({ phase: "waiting", link: request.deep_link });

      const deadline = new Date(request.expires_at).getTime();
      const timer = window.setInterval(async () => {
        if (Date.now() > deadline) {
          window.clearInterval(timer);
          setTelegram({
            phase: "error",
            message: t("auth.err.expired"),
          });
          return;
        }
        try {
          const status = await claimTelegramDeepLink(request.poll_token);
          if (status.status === "approved") {
            window.clearInterval(timer);
            router.replace(status.next ?? next);
            router.refresh();
          } else if (status.status === "expired" || status.status === "unknown") {
            window.clearInterval(timer);
            setTelegram({
              phase: "error",
              message: t("auth.err.expired"),
            });
          }
        } catch {
          // A transient network blip should not kill the wait; the
          // deadline check above ends it eventually.
        }
      }, POLL_INTERVAL_MS);
    } catch {
      setTelegram({
        phase: "error",
        message: t("auth.err.telegramStart"),
      });
    }
  }, [next, router, t]);

  // --- Telegram: Login Widget (only when a domain is registered) ---

  useEffect(() => {
    const slot = widgetSlot.current;
    if (
      !open ||
      available?.telegram_mode !== "widget" ||
      !available?.telegram ||
      !available.telegram_bot ||
      !slot
    ) {
      return;
    }
    slot.innerHTML = "";

    const script = document.createElement("script");
    script.src = "https://telegram.org/js/telegram-widget.js?22";
    script.async = true;
    script.setAttribute("data-telegram-login", available.telegram_bot);
    script.setAttribute("data-size", "large");
    script.setAttribute("data-radius", "12");
    script.setAttribute("data-request-access", "write");
    script.setAttribute(
      "data-auth-url",
      `${window.location.origin}/api/v1/auth/telegram/callback?next=${encodeURIComponent(next)}`
    );
    slot.appendChild(script);

    return () => {
      slot.innerHTML = "";
    };
  }, [open, available, next]);

  useEffect(() => {
    if (open) {
      setMounted(true);
      return;
    }
    const timer = setTimeout(() => setMounted(false), EXIT_MS);
    return () => clearTimeout(timer);
  }, [open]);

  if (!mounted) return null;
  const closing = !open;

  const useWidget = available?.telegram_mode === "widget";

  return (
    <div
      className={`fixed inset-0 z-[100] flex items-end justify-center bg-navy/50 p-0 backdrop-blur-sm sm:items-center sm:p-4 ${
        closing ? "pointer-events-none animate-overlay-out" : "animate-overlay-in"
      }`}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="auth-modal-title"
        className={`w-full max-w-[420px] ${closing ? "animate-modal-out" : "animate-fade-up"} relative rounded-t-3xl bg-card p-6 shadow-2xl sm:rounded-3xl sm:p-8`}
      >
        <button
          ref={closeRef}
          type="button"
          onClick={onClose}
          aria-label={t("auth.close")}
          className="focusable absolute right-4 top-4 rounded-xl p-2 text-muted transition-colors hover:bg-card-hover hover:text-ink"
        >
          <X className="h-5 w-5" />
        </button>

        <Image
          src="/images/m-logo.png"
          alt="InMotion"
          width={160}
          height={160}
          priority
          className="mx-auto h-24 w-24 object-contain sm:h-28 sm:w-28"
        />

        <h2 id="auth-modal-title" className="mt-4 text-center text-2xl font-bold tracking-tight text-ink">
          {t("auth.welcome")}
        </h2>
        <p className="mt-2 text-center text-sm leading-relaxed text-muted">
          {t("auth.intro")}
        </p>

        {error && (
          <p
            role="alert"
            className="mt-5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-sm text-rose-700"
          >
            {error}
          </p>
        )}

        <div className="mt-6 flex flex-col gap-3">
          <button
            type="button"
            onClick={() => startGoogle(next)}
            disabled={available !== null && !available.google}
            className="focusable flex h-12 w-full items-center justify-center gap-3 rounded-xl border border-line bg-card text-sm font-semibold text-ink transition-colors hover:bg-card-hover disabled:cursor-not-allowed disabled:opacity-50"
          >
            <GoogleMark />
            {t("auth.google")}
          </button>

          {useWidget ? (
            <div className="flex justify-center" ref={widgetSlot} />
          ) : telegram.phase === "waiting" ? (
            <div className="rounded-xl border border-[#229ED9]/30 bg-[#229ED9]/5 p-4 text-center">
              <Loader2 className="mx-auto h-5 w-5 animate-spin text-[#229ED9]" aria-hidden />
              <p className="mt-2 text-sm font-semibold text-ink">
                {t("auth.tgConfirm")}
              </p>
              <p className="mt-1 text-xs leading-relaxed text-muted">
                {t("auth.tgPress", { start: "\u0000" })
                  .split("\u0000")
                  .flatMap((part, i) => (i === 0 ? [part] : [<strong key="s">Start</strong>, part]))}
              </p>
              <a
                href={telegram.link}
                target="_blank"
                rel="noreferrer"
                className="focusable mt-3 inline-flex items-center gap-1.5 rounded-lg text-xs font-semibold text-[#229ED9] hover:underline"
              >
                {t("auth.tgNotOpened")}
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </div>
          ) : (
            <>
              <button
                type="button"
                onClick={beginTelegram}
                disabled={
                  telegram.phase === "starting" || (available !== null && !available.telegram)
                }
                className="focusable flex h-12 w-full items-center justify-center gap-3 rounded-xl bg-[#229ED9] text-sm font-semibold text-white transition-colors hover:bg-[#1c8ec2] disabled:cursor-not-allowed disabled:opacity-50"
              >
                {telegram.phase === "starting" ? (
                  <Loader2 className="h-5 w-5 animate-spin" aria-hidden />
                ) : (
                  <TelegramMark />
                )}
                {t("auth.telegram")}
              </button>
              {telegram.phase === "error" && (
                <p role="alert" className="text-sm text-rose-700">
                  {telegram.message}
                </p>
              )}
            </>
          )}
        </div>

        {demos.length > 0 && (
          <div className="mt-6">
            <div className="flex items-center gap-3 text-xs font-semibold uppercase tracking-wider text-muted">
              <span className="h-px flex-1 bg-line" /> Yoki demo akkaunt <span className="h-px flex-1 bg-line" />
            </div>
            <div className="mt-3 grid gap-2">
              {demos.map((d) => (
                <button
                  key={d.role}
                  type="button"
                  disabled={demoBusy !== null}
                  onClick={async () => {
                    setDemoBusy(d.role);
                    setError(null);
                    try {
                      await demoLogin(d.role);
                      // Staff roles live in the Education area; the student goes where they were headed.
                      router.replace(d.role === "student" ? next : "/education");
                    } catch {
                      setError("Demo akkauntga kirib bo'lmadi. Qayta urinib ko'ring.");
                      setDemoBusy(null);
                    }
                  }}
                  className="focusable group flex items-center gap-3 rounded-xl border border-line bg-card px-3.5 py-2.5 text-left transition-all hover:-translate-y-0.5 hover:border-primary/50 hover:bg-primary-tint disabled:opacity-60"
                >
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary-tint text-sm font-extrabold text-primary">
                    {demoBusy === d.role ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : d.role === "student" ? "O" : d.role === "teacher" ? "T" : "M"}
                  </span>
                  <span className="min-w-0">
                    <span className="block text-sm font-bold text-ink">{d.name}</span>
                    <span className="block truncate text-xs text-muted">{d.description}</span>
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}

        {available !== null && !available.google && !available.telegram && (
          <p className="mt-4 text-xs leading-relaxed text-muted">
{t("auth.none")}
          </p>
        )}

        <p className="mt-6 text-center text-xs leading-relaxed text-muted">
          {t("auth.terms")}
        </p>
      </div>
    </div>
  );
}

function GoogleMark() {
  return (
    <svg className="h-5 w-5" viewBox="0 0 24 24" aria-hidden>
      <path
        fill="#4285F4"
        d="M23.52 12.27c0-.85-.08-1.67-.22-2.45H12v4.63h6.46a5.52 5.52 0 0 1-2.4 3.62v3h3.88c2.27-2.09 3.58-5.17 3.58-8.8Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.96-1.08 7.94-2.91l-3.88-3.01c-1.08.72-2.45 1.15-4.06 1.15-3.13 0-5.78-2.11-6.73-4.95H1.26v3.1A12 12 0 0 0 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.27 14.28a7.2 7.2 0 0 1 0-4.56v-3.1H1.26a12 12 0 0 0 0 10.76l4.01-3.1Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.44-3.44C17.95 1.19 15.23 0 12 0A12 12 0 0 0 1.26 6.62l4.01 3.1C6.22 6.86 8.87 4.75 12 4.75Z"
      />
    </svg>
  );
}

function TelegramMark() {
  return (
    <svg className="h-5 w-5" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
      <path d="M21.9 4.3 18.6 20c-.25 1.1-.9 1.37-1.82.85l-5.03-3.7-2.43 2.33c-.27.27-.5.5-1.01.5l.36-5.12L17.9 6.4c.4-.36-.09-.56-.63-.2L5.76 13.4.9 11.88c-1.06-.33-1.08-1.06.22-1.57L20.53 2.8c.88-.32 1.65.2 1.37 1.5Z" />
    </svg>
  );
}
