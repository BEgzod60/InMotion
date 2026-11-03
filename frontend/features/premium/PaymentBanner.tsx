"use client";

import Image from "next/image";
import { Lock, ShieldCheck, Zap } from "lucide-react";

const POINTS = [
  { icon: ShieldCheck, text: "Xavfsiz to'lov" },
  { icon: Zap, text: "Bir necha soniyada" },
  { icon: Lock, text: "Karta ma'lumotlari saqlanmaydi" },
];

/**
 * Hero artwork for the payment section (mascot, phone, Click and Payme).
 * Full: the 16:9 picture (cropped wider from `md` up so the plans stay near the top) with a headline in its empty top-right corner
 * (below `md` the same text moves under the picture so it never covers it).
 * Compact: a slim crop for pages where the picture is only decoration.
 */
export function PaymentBanner({ compact = false }: { compact?: boolean }) {
  return (
    <section className="edu-rise" aria-label="To'lov usullari: Click va Payme">
      <div
        className={`group relative overflow-hidden rounded-3xl border border-white/40 bg-[#5BA8FF] shadow-[0_24px_60px_-28px_rgb(1_101_254/0.65)] ${
          compact ? "aspect-[3/1]" : "aspect-[16/9] md:aspect-[2.2/1] lg:aspect-[2.6/1]"
        }`}
      >
        <Image
          src="/images/tolov-qismi.webp"
          alt="UPscore maskoti telefon yonida: obunani Click yoki Payme orqali to'lash"
          fill
          priority
          sizes="(min-width: 1320px) 1272px, 100vw"
          className={`object-cover transition-transform duration-[1400ms] ease-out group-hover:scale-[1.025] ${compact ? "object-[50%_62%]" : "md:object-[50%_58%] lg:object-[50%_60%]"}`}
        />

        {!compact && (
          <div className="pointer-events-none absolute right-[5%] top-[8%] hidden w-[50%] text-[#031B53] md:block">
            <p className="text-[clamp(10px,1.1vw,14px)] font-bold uppercase tracking-[0.22em] text-[#0A3FB8]">UPscore Payment</p>
            <h2 className="mt-2 text-[clamp(20px,3.1vw,44px)] font-extrabold leading-[1.1] tracking-tight">
              Obunani qulay va xavfsiz to&apos;lang
            </h2>
            <ul className="mt-4 flex flex-wrap gap-2">
              {POINTS.map(({ icon: Icon, text }, i) => (
                <li key={text} className={`${i === POINTS.length - 1 ? "hidden lg:flex" : "flex"} items-center gap-1.5 rounded-full border border-white/60 bg-white/55 px-3 py-1.5 text-[clamp(10px,1vw,13px)] font-semibold backdrop-blur-sm`}>
                  <Icon className="h-3.5 w-3.5 text-[#0165FE]" aria-hidden /> {text}
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      {!compact && (
        <div className="mt-3 md:hidden">
          <h2 className="text-xl font-extrabold tracking-tight text-ink">Obunani qulay va xavfsiz to&apos;lang</h2>
          <ul className="mt-2 flex flex-wrap gap-2">
            {POINTS.map(({ icon: Icon, text }) => (
              <li key={text} className="chip"><Icon className="h-3.5 w-3.5 text-primary" aria-hidden /> {text}</li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
