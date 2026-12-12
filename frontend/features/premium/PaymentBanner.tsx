"use client";

import Image from "next/image";
import { WheelWord } from "@/features/premium/WheelWord";

const WORDS = ["qulay", "xavfsiz", "tezkor", "ishonchli"];

/**
 * Hero artwork for the payment section (mascot, phone, Click and Payme).
 * Full: the 16:9 picture (cropped wider from `md` up so the plans stay near the top) with a headline in its empty top-right corner
 * (on phones it is stacked on three lines in the same corner).
 * Compact: a slim crop for pages where the picture is only decoration.
 */
export function PaymentBanner({ compact = false }: { compact?: boolean }) {
  return (
    <section className="edu-rise" aria-label="To'lov usullari: Click va Payme">
      <div
        className={`group relative overflow-hidden rounded-3xl border border-white/40 bg-[#5BA8FF] shadow-[0_24px_60px_-28px_rgb(236_72_153/0.65)] ${
          compact ? "aspect-[3/1]" : "aspect-[16/9] md:aspect-[2.5/1] lg:aspect-[3/1]"
        }`}
      >
        <Image
          src="/images/tolov-page-bg-pict.png"
          alt="InMotion maskoti telefon yonida: obunani Click yoki Payme orqali to'lash"
          fill
          priority
          sizes="(min-width: 1320px) 1272px, 100vw"
          className={`object-cover transition-transform duration-[1400ms] ease-out group-hover:scale-[1.025] ${compact ? "object-[50%_62%]" : "md:object-[50%_60%] lg:object-[50%_62%]"}`}
        />

        {!compact && (
          // Phones: the headline sits in the picture's empty top-right corner, on three
          // lines so the drum's faded neighbours have room above and below.
          <h2 className="pointer-events-none absolute right-[3%] top-[3%] flex w-[48%] flex-col items-center gap-[1em] text-center text-[clamp(12px,3.75vw,20px)] font-extrabold leading-[1.2] tracking-tight text-[#3B0764] md:hidden">
            <span>Obunani</span>
            <WheelWord words={WORDS} />
            <span>tarzda to&apos;lang</span>
          </h2>
        )}

        {!compact && (
          <div className="pointer-events-none absolute right-[5%] top-[3.5%] hidden w-[50%] text-[#3B0764] md:block">
            <p className="text-[clamp(10px,1.1vw,14px)] font-bold uppercase tracking-[0.22em] text-[#7E22CE]">InMotion Payment</p>
            <h2 className="mt-[clamp(18px,3.2vw,46px)] whitespace-nowrap text-[clamp(18px,2.5vw,36px)] font-extrabold leading-[1.2] tracking-tight">
              Obunani <WheelWord words={WORDS} /> tarzda to&apos;lang
            </h2>
          </div>
        )}
      </div>

    </section>
  );
}
