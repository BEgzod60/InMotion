"use client";

import { useLanguage } from "@/components/providers/LanguageProvider";

/**
 * Branded loading state: the running "U" mascot with a ground shadow, a
 * sweeping progress bar and a pulsing "Yuklanmoqda" label.
 *
 * `fullscreen` fills the viewport (app start, exam load); otherwise it fills
 * the space of the block it is placed in. Reduced-motion users get a still
 * mascot via the global prefers-reduced-motion rule.
 */
export function LoadingScreen({
  title,
  detail,
  fullscreen = true,
}: {
  title?: string;
  detail?: string;
  fullscreen?: boolean;
}) {
  const { t } = useLanguage();
  const heading = title ?? t("load.loading");
  return (
    <div
      role="status"
      aria-live="polite"
      className={`flex flex-col items-center justify-center gap-5 bg-bg px-6 text-center ${
        fullscreen ? "min-h-screen" : "min-h-[50vh]"
      }`}
    >
      <div className="relative flex w-44 flex-col items-center sm:w-52">
        {/* soft glow behind the mascot */}
        <div className="absolute inset-x-4 top-4 h-32 rounded-full bg-primary/20 blur-3xl" aria-hidden />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/images/u-mascot.png"
          alt=""
          width={420}
          height={378}
          className="relative w-full animate-mascot-run select-none drop-shadow-xl"
          draggable={false}
        />
        <div
          className="mt-1 h-2.5 w-24 animate-mascot-shadow rounded-full bg-ink/40 blur-[3px]"
          aria-hidden
        />
      </div>

      <div className="h-1.5 w-44 overflow-hidden rounded-full bg-card-hover sm:w-52">
        <div className="h-full w-2/5 animate-load-bar rounded-full bg-gradient-to-r from-primary to-[#fbc84e]" />
      </div>

      <div>
        <p className="text-lg font-bold text-ink sm:text-xl">
          {heading}
          <span aria-hidden className="ml-0.5 inline-flex">
            {[0, 1, 2].map((i) => (
              <span key={i} className="animate-dot-blink" style={{ animationDelay: `${i * 0.2}s` }}>
                .
              </span>
            ))}
          </span>
        </p>
        {detail && <p className="mx-auto mt-1 max-w-sm text-sm text-muted">{detail}</p>}
      </div>
    </div>
  );
}
