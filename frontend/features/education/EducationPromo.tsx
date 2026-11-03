"use client";

import Image from "next/image";
import Link from "next/link";
import { ArrowRight, BarChart3, CalendarClock, ClipboardList, FolderKanban, Megaphone, Users } from "lucide-react";
import { Reveal } from "@/components/ui/Reveal";
import { useAsync } from "@/lib/hooks/useAsync";
import { eduApi } from "@/lib/educationApi";

const FEATURES = [
  { icon: FolderKanban, title: "Guruhlar", text: "O'quvchilarni guruhlarga ajrating" },
  { icon: ClipboardList, title: "Mock testlar", text: "Qo'lda, fayldan yoki AI bilan" },
  { icon: CalendarClock, title: "Jonli imtihon", text: "Belgilangan vaqtda, taymer bilan" },
  { icon: BarChart3, title: "Natijalar", text: "Analitika, Excel va PDF hisobot" },
  { icon: Users, title: "Takliflar", text: "Qidirish, havola yoki fayl orqali" },
  { icon: Megaphone, title: "E'lonlar", text: "Guruhlarga bildirishnoma yuboring" },
];

/**
 * Dashboard advert for UPscore Education, shown to every signed-in user: it says
 * the section exists and what is in it. A member sees their centers as shortcuts,
 * anyone else is invited to open one.
 */
export function EducationPromo() {
  const centers = useAsync(() => eduApi.centers(), []);
  const mine = centers.data ?? [];

  return (
    <Reveal className="block">
      <section
        aria-label="UPscore Education"
        className="relative isolate overflow-hidden rounded-3xl border border-white/10 bg-gradient-to-br from-[#241670] via-[#2B3FD0] to-[#0165FE] p-5 text-white shadow-[0_26px_60px_-30px_rgb(43_63_208/0.8)] sm:p-9"
      >
        {/* dotted pattern + drifting light */}
        <div
          aria-hidden
          className="absolute inset-0 -z-10 opacity-[0.14]"
          style={{ backgroundImage: "radial-gradient(#fff 1px, transparent 1px)", backgroundSize: "22px 22px" }}
        />
        <div aria-hidden className="absolute -right-16 -top-24 -z-10 h-72 w-72 animate-float rounded-full bg-[#8DCFF8]/35 blur-3xl" />
        <div aria-hidden className="absolute -bottom-28 left-1/3 -z-10 h-64 w-64 animate-float rounded-full bg-[#7C5CFF]/45 blur-3xl [animation-delay:-3s]" />

        <div className="grid items-center gap-6 lg:grid-cols-[minmax(0,1fr)_260px] lg:gap-10">
          <div className="min-w-0">
            <span className="inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1 text-xs font-bold uppercase tracking-[0.16em] backdrop-blur">
              <span className="edu-live-dot h-2 w-2 rounded-full bg-[#7CF2C1]" aria-hidden /> Yangi · UPscore Education
            </span>
            <h2 className="mt-4 max-w-xl text-2xl font-extrabold leading-tight tracking-tight sm:text-4xl">
              O&apos;quv markazingiz uchun mustaqil boshqaruv paneli
            </h2>
            <p className="mt-2 max-w-xl text-sm text-white/80 sm:text-base">
              Guruhlar, mock testlar, jonli imtihonlar va natijalar tahlili: hammasi bir joyda. Har bir markazning ma&apos;lumotlari alohida va xavfsiz.
            </p>

            <ul className="mt-6 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
              {FEATURES.map(({ icon: Icon, title, text }, i) => (
                <li
                  key={title}
                  style={{ "--i": i } as React.CSSProperties}
                  className="edu-rise group/tile rounded-2xl border border-white/15 bg-white/10 p-3 backdrop-blur-sm transition-all duration-200 hover:-translate-y-1 hover:bg-white/20"
                >
                  <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/20 transition-transform duration-200 group-hover/tile:scale-110">
                    <Icon className="h-[18px] w-[18px]" aria-hidden />
                  </span>
                  <p className="mt-2 text-sm font-bold">{title}</p>
                  <p className="mt-0.5 hidden text-xs leading-snug text-white/70 sm:block">{text}</p>
                </li>
              ))}
            </ul>

            <div className="mt-6 flex flex-wrap items-center gap-3">
              <Link
                href="/education"
                className="focusable group inline-flex items-center gap-2 rounded-xl bg-white px-5 py-3 text-sm font-extrabold text-[#241670] shadow-lg transition-all hover:-translate-y-0.5 hover:shadow-xl"
              >
                {mine.length > 0 ? "Markazlarimga o'tish" : "O'quv markazi ochish"}
                <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" aria-hidden />
              </Link>
              {mine.length === 0 && (
                <Link href="/education" className="focusable rounded-xl border border-white/30 px-4 py-3 text-sm font-semibold text-white/90 hover:bg-white/10">
                  Batafsil ko&apos;rish
                </Link>
              )}
              {mine.slice(0, 3).map((c) => (
                <Link
                  key={c.id}
                  href={c.my_role === "student" ? `/education/${c.id}` : `/education/manage/${c.id}`}
                  className="focusable max-w-[11rem] truncate rounded-full border border-white/25 bg-white/10 px-3.5 py-2 text-sm font-semibold hover:bg-white/20"
                >
                  {c.name}
                </Link>
              ))}
            </div>
          </div>

          <div className="relative hidden justify-center lg:flex" aria-hidden>
            <Image
              src="/images/salom-mascot.png"
              alt=""
              width={560}
              height={520}
              className="animate-float h-auto w-[250px] drop-shadow-[0_22px_26px_rgb(8_10_70/0.5)]"
            />
            <span className="edu-tick absolute left-2 top-4 text-2xl text-[#FACC5C]">✦</span>
            <span className="edu-tick absolute bottom-10 right-0 text-lg text-white/80" style={{ animationDelay: "0.6s" }}>✦</span>
          </div>
        </div>

        {/* phones: a small mascot waves from the bottom corner, next to the buttons */}
        <Image
          src="/images/salom-mascot.png"
          alt=""
          aria-hidden
          width={560}
          height={520}
          className="animate-float pointer-events-none absolute bottom-3 right-3 h-auto w-[104px] drop-shadow-lg lg:hidden"
        />
      </section>
    </Reveal>
  );
}
