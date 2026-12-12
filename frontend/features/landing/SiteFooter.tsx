"use client";

import Image from "next/image";
import Link from "next/link";
import { Mail, Phone, Send } from "lucide-react";
import { useLanguage } from "@/components/providers/LanguageProvider";
import type { MessageKey } from "@/lib/i18n/messages";

const COLUMNS: { heading: MessageKey; links: { href: string; label: MessageKey }[] }[] = [
  {
    heading: "footer.platform",
    links: [
      { href: "/", label: "nav.home" },
      { href: "/app/tests", label: "nav.exams" },
    ],
  },
  {
    heading: "footer.company",
    links: [
      { href: "/app/about", label: "nav.about" },
      { href: "/#narxlar", label: "nav.pricing" },
      { href: "/#blog", label: "nav.blog" },
    ],
  },
];

const CONTACTS = [
  { icon: Send, label: "@InMotione_bot", href: "https://t.me/InMotione_bot" },
  { icon: Mail, label: "info@inmotion.uz", href: "mailto:info@inmotion.uz" },
  { icon: Phone, label: "+998 93 384 93 50", href: "tel:+998933849350" },
];

/**
 * Near-black footer closing a white page. The two tones carry the whole
 * design: white for anything you act on, white at low opacity for the rest,
 * and a single hairline to separate the legal strip.
 */
export function SiteFooter({ onSignIn }: { onSignIn?: () => void }) {
  const { t } = useLanguage();
  return (
    <footer className="mt-auto bg-[#07070B] text-white">
      <div className="mx-auto max-w-[1320px] px-4 py-14 sm:px-6">
        <div className="grid gap-10 md:grid-cols-[1.4fr_1fr_1fr_1.2fr]">
          <div>
            <Link href="/" className="focusable inline-flex items-center gap-2 rounded-xl">
              {/* The mark is dark-on-light, so it gets a white plate rather
                  than sitting invisibly on the black. */}
              <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-white">
                <Image
                  src="/images/m-logo.png"
                  alt=""
                  width={28}
                  height={28}
                  className="h-7 w-7 object-contain"
                />
              </span>
              <span className="text-xl font-extrabold tracking-tight text-white">
                InMotion
              </span>
            </Link>

            <p className="mt-4 max-w-xs text-sm leading-relaxed text-white/55">
              {t("footer.tagline")}
            </p>

            {/* Signed-in pages pass no handler, so there is nothing to sign in to. */}
            {onSignIn && (
              <button
                type="button"
                onClick={onSignIn}
                className="focusable mt-6 inline-flex h-11 items-center justify-center rounded-xl bg-white px-5 text-sm font-semibold text-[#07070B] transition-all duration-200 hover:-translate-y-0.5 hover:bg-white/90"
              >
                {t("auth.signIn")}
              </button>
            )}
          </div>

          {COLUMNS.map((column) => (
            <nav key={column.heading} aria-label={t(column.heading)}>
              <h2 className="text-sm font-semibold uppercase tracking-wider text-white">
                {t(column.heading)}
              </h2>
              <ul className="mt-4 space-y-3">
                {column.links.map((link) => (
                  <li key={link.href}>
                    <Link
                      href={link.href}
                      className="focusable text-sm text-white/55 transition-colors hover:text-white"
                    >
                      {t(link.label)}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          ))}

          <div>
            <h2 className="text-sm font-semibold uppercase tracking-wider text-white">
              {t("footer.contact")}
            </h2>
            <ul className="mt-4 space-y-3">
              {CONTACTS.map(({ icon: IconComponent, label, href }) => (
                <li key={label}>
                  <a
                    href={href}
                    target={href.startsWith("http") ? "_blank" : undefined}
                    rel={href.startsWith("http") ? "noopener noreferrer" : undefined}
                    className="focusable group flex items-center gap-3 text-sm text-white/55 transition-colors hover:text-white"
                  >
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-white/15 bg-white/5 transition-colors duration-200 group-hover:border-white/40 group-hover:bg-white/10">
                      <IconComponent className="h-[18px] w-[18px] text-white" aria-hidden />
                    </span>
                    {label}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>

      <div className="border-t border-white/10">
        <div className="mx-auto flex max-w-[1320px] flex-col gap-3 px-4 py-6 text-xs text-white/40 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <p>© {new Date().getFullYear()} InMotion. {t("footer.rights")}</p>
          <p className="max-w-xl sm:text-right">
            SAT is a registered trademark of College Board, which is not affiliated
            with, and does not endorse, this platform.
          </p>
        </div>
      </div>
    </footer>
  );
}
