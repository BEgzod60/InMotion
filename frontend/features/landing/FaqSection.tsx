"use client";

import { useState } from "react";
import { ChevronDown } from "lucide-react";
import { Reveal } from "@/components/ui/Reveal";

// Edit the questions and answers here. Answers describe what the platform
// does today; update the pricing, cancellation and payment answers once
// the subscription and payment provider are live.
const FAQS = [
  {
    question: "UPscore qanday ishlaydi?",
    answer:
      "Yo'nalishni tanlaysiz (SAT, IELTS, Milliy sertifikat, Tillar…) va haqiqiy imtihon formatidagi testni boshlaysiz: taymer, kalkulyator va modullar xuddi imtihondagidek ishlaydi. Tugagach ballingiz, har bir savol bo'yicha tahlil va kuchsiz tomonlaringiz ko'rsatiladi. Natijalaringiz profilingizda saqlanib, progressingizni kuzatib borasiz.",
  },
  {
    question: "Bepul va Premium o'rtasidagi farq nima?",
    answer:
      "Birinchi mock test bepul — to'lovsiz platformani sinab ko'rishingiz mumkin. Ba'zi testlar va kurslar bepul, ba'zilari pullik deb belgilanadi. Premium tarif rejalari tayyorlanmoqda; e'lon qilinganda narx va imkoniyatlar shu yerda va «Narxlar» bo'limida ko'rsatiladi.",
  },
  {
    question: "AI qanday ishlaydi?",
    answer:
      "Sun'iy intellekt savollar uchun tushuntirishlar tayyorlashda yordam beradi: noto'g'ri javob bergan savolingizda nima uchun xato ekanini va to'g'ri yechim yo'lini ko'rasiz. Savollar bazasiga yangi testlarni qo'shishda ham AI import qilingan materialni savollarga ajratib beradi.",
  },
  {
    question: "Obunani bekor qilsam bo'ladimi?",
    answer:
      "Pullik obunalar hali ishga tushirilmagan, shuning uchun hozir bekor qiladigan narsa yo'q — bepul testlardan to'liq foydalanishingiz mumkin. Obuna e'lon qilinganda bekor qilish shartlari aniq yoziladi.",
  },
  {
    question: "Qanday to'lov usullari mavjud?",
    answer:
      "To'lov tizimi hozircha ulanmagan. Pullik imkoniyatlar ochilganda mavjud to'lov usullari shu yerda e'lon qilinadi. Yangiliklardan xabardor bo'lish uchun Telegram botimizga ulanib qo'ying: @UPscoree_bot.",
  },
];

export function FaqSection() {
  // One item open at a time keeps the list short on mobile.
  const [open, setOpen] = useState<number | null>(0);

  return (
    <section id="faq" className="mx-auto mt-16 max-w-[1320px] scroll-mt-20 px-4 sm:px-6">
      <Reveal className="mx-auto max-w-3xl text-center">
        <p className="text-sm font-semibold text-primary">Savol-javob</p>
        <h2 className="mt-1 text-2xl font-bold tracking-tight text-ink sm:text-[1.75rem]">
          Ko&apos;p so&apos;raladigan savollar
        </h2>
      </Reveal>

      <div className="mx-auto mt-8 flex max-w-3xl flex-col gap-3">
        {FAQS.map(({ question, answer }, index) => {
          const isOpen = open === index;
          return (
            <Reveal key={question} delay={index * 70}>
              <div
                className={`card overflow-hidden transition-all duration-300 ${
                  isOpen
                    ? "border-primary/50 shadow-[0_10px_36px_-18px_rgb(var(--primary)/0.7)]"
                    : "hover:border-primary/30"
                }`}
              >
                <h3>
                  <button
                    type="button"
                    id={`faq-q-${index}`}
                    aria-expanded={isOpen}
                    aria-controls={`faq-a-${index}`}
                    onClick={() => setOpen(isOpen ? null : index)}
                    className="focusable flex w-full items-center justify-between gap-4 px-5 py-4 text-left font-semibold text-ink"
                  >
                    {question}
                    <ChevronDown
                      aria-hidden
                      className={`h-5 w-5 shrink-0 text-primary transition-transform duration-300 ${
                        isOpen ? "rotate-180" : ""
                      }`}
                    />
                  </button>
                </h3>
                {/* Animating grid rows 0fr -> 1fr opens to the content's real
                    height without measuring it in JavaScript. */}
                <div
                  id={`faq-a-${index}`}
                  role="region"
                  aria-labelledby={`faq-q-${index}`}
                  className={`grid transition-[grid-template-rows] duration-300 ease-out ${
                    isOpen ? "grid-rows-[1fr]" : "grid-rows-[0fr]"
                  }`}
                >
                  <div className="overflow-hidden">
                    <p className="px-5 pb-5 text-sm leading-relaxed text-muted">{answer}</p>
                  </div>
                </div>
              </div>
            </Reveal>
          );
        })}
      </div>
    </section>
  );
}
