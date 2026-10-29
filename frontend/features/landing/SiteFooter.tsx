"use client";

import Image from "next/image";
import Link from "next/link";
import { Mail, Phone, Send } from "lucide-react";

const COLUMNS = [
  {
    heading: "Platforma",
    links: [
      { href: "/", label: "Bosh sahifa" },
      { href: "/app/tests", label: "Imtihonlar" },
      { href: "/app/courses", label: "Kurslar" },
    ],
  },
  {
    heading: "Kompaniya",
    links: [
      { href: "/app/about", label: "Biz haqimizda" },
      { href: "/#narxlar", label: "Narxlar" },
      { href: "/#blog", label: "Blog" },
    ],
  },
];

const CONTACTS = [
  { icon: Send, label: "@UPscoree_bot", href: "https://t.me/UPscoree_bot" },
  { icon: Mail, label: "info@upscore.uz", href: "mailto:info@upscore.uz" },
  { icon: Phone, label: "+998 90 000 00 00", href: "tel:+998900000000" },
];

/**
 * Near-black footer closing a white page. The two tones carry the whole
 * design: white for anything you act on, white at low opacity for the rest,
 * and a single hairline to separate the legal strip.
 */
export function SiteFooter({ onSignIn }: { onSignIn?: () => void }) {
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
                  src="/images/logo.png"
                  alt=""
                  width={28}
                  height={28}
                  className="h-7 w-7 object-contain"
                />
              </span>
              <span className="text-xl font-extrabold tracking-tight text-white">
                UPscore
              </span>
            </Link>

            <p className="mt-4 max-w-xs text-sm leading-relaxed text-white/55">
              SAT, IELTS, Milliy sertifikat va boshqa imtihonlarga bitta
              platformada tayyorlaning.
            </p>

            {/* Signed-in pages pass no handler, so there is nothing to sign in to. */}
            {onSignIn && (
              <button
                type="button"
                onClick={onSignIn}
                className="focusable mt-6 inline-flex h-11 items-center justify-center rounded-xl bg-white px-5 text-sm font-semibold text-[#07070B] transition-all duration-200 hover:-translate-y-0.5 hover:bg-white/90"
              >
                Kirish
              </button>
            )}
          </div>

          {COLUMNS.map((column) => (
            <nav key={column.heading} aria-label={column.heading}>
              <h2 className="text-sm font-semibold uppercase tracking-wider text-white">
                {column.heading}
              </h2>
              <ul className="mt-4 space-y-3">
                {column.links.map((link) => (
                  <li key={link.label}>
                    <Link
                      href={link.href}
                      className="focusable text-sm text-white/55 transition-colors hover:text-white"
                    >
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          ))}

          <div>
            <h2 className="text-sm font-semibold uppercase tracking-wider text-white">
              Bog&apos;lanish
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
          <p>© {new Date().getFullYear()} UPscore. Barcha huquqlar himoyalangan.</p>
          <p className="max-w-xl sm:text-right">
            SAT is a registered trademark of College Board, which is not affiliated
            with, and does not endorse, this platform.
          </p>
        </div>
      </div>
    </footer>
  );
}
