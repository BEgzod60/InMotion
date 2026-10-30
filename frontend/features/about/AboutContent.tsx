"use client";

import Image from "next/image";
import Link from "next/link";
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  FileText,
  GraduationCap,
  HelpCircle,
  Home,
  Layers,
  Library,
  Target,
  Users,
  Zap,
} from "lucide-react";
import { FloatingIcons } from "@/components/ui/FloatingIcons";
import { PricingSection } from "@/features/landing/PricingSection";
import { CountUp } from "@/components/ui/CountUp";
import { Reveal } from "@/components/ui/Reveal";
import { catalogApi } from "@/lib/catalogApi";
import { useAsync } from "@/lib/hooks/useAsync";

const WHY = [
  {
    icon: GraduationCap,
    tint: "tint-blue",
    accent: "acc-blue",
    title: "Sifatli kontent",
    body: "Xalqaro standartlarga mos testlar va kurslar",
  },
  {
    icon: Users,
    tint: "tint-green",
    accent: "acc-green",
    title: "Tajribali ustozlar",
    body: "Soha mutaxassislari tomonidan yaratilgan materiallar",
  },
  {
    icon: Zap,
    tint: "tint-violet",
    accent: "acc-violet",
    title: "Natijaga yo'naltirilgan",
    body: "Har bir o'quvchining maqsadiga mos reja",
  },
];

/** Dark royal-blue page body; the header and footer around it are the shared ones. */
export function AboutContent({
  onStart,
  onChoosePlan,
}: {
  onStart: () => void;
  onChoosePlan: () => void;
}) {
  const stats = useAsync(() => catalogApi.stats(), []);
  const ready = !stats.loading && stats.data !== null;

  // Real numbers from the database — nothing on this page is invented.
  const items = [
    { icon: Users, label: "Faol o'quvchilar", value: stats.data?.active_students ?? 0 },
    { icon: Library, label: "Kurslar", value: stats.data?.courses ?? 0 },
    { icon: Layers, label: "Mavzular (darslar)", value: stats.data?.lessons ?? 0 },
    { icon: FileText, label: "Testlar", value: stats.data?.tests ?? 0 },
    { icon: HelpCircle, label: "Savollar", value: stats.data?.questions ?? 0 },
    {
      icon: CheckCircle2,
      label: "Yakunlangan urinishlar",
      value: stats.data?.completed_attempts ?? 0,
    },
  ];

  return (
    <div className="bg-[#050E2B] text-white">
      {/* Hero */}
      <section className="relative isolate overflow-hidden">
        <div
          className="absolute inset-0 -z-10 bg-[radial-gradient(900px_500px_at_80%_20%,rgba(1,101,254,0.35),transparent_70%)]"
          aria-hidden
        />
        <div className="mx-auto grid max-w-[1320px] items-center gap-10 px-4 pb-12 pt-14 sm:px-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] lg:pt-20">
          <div className="relative z-10 max-w-xl">
            <span className="inline-flex animate-rise-in items-center gap-2 rounded-full border border-white/20 bg-white/5 px-3.5 py-1.5 text-sm font-medium text-[#7FB0FF]">
              <Home className="h-4 w-4" aria-hidden />
              Biz haqimizda
            </span>

            <h1
              className="mt-6 animate-rise-in text-4xl font-extrabold leading-[1.1] tracking-tight sm:text-5xl lg:text-[3.4rem]"
              style={{ animationDelay: "90ms" }}
            >
              Ta&apos;lim orqali
              <span className="block text-[#3B8CFF]">katta imkoniyatlar</span>
            </h1>

            <p
              className="mt-6 animate-rise-in text-base leading-relaxed text-white/75 sm:text-lg"
              style={{ animationDelay: "180ms" }}
            >
              UPscore — bu SAT, IELTS, Milliy sertifikat va boshqa imtihonlarga tayyorlanish
              uchun yaratilgan zamonaviy ta&apos;lim platformasi. Bizning maqsadimiz — har bir
              o&apos;quvchiga sifatli, qulay va natijaga yo&apos;naltirilgan ta&apos;lim
              imkoniyatini taqdim etish.
            </p>

            <div
              className="mt-8 flex animate-rise-in flex-wrap gap-3"
              style={{ animationDelay: "270ms" }}
            >
              <a
                href="#hikoya"
                className="btn focusable h-12 bg-[#0165FE] px-6 text-base text-white shadow-[0_10px_30px_-8px_rgba(1,101,254,0.8)] hover:bg-[#004FD6]"
              >
                Bizning maqsadimiz <ArrowRight className="h-4 w-4" aria-hidden />
              </a>
              <Link
                href="/app/tests"
                className="btn focusable h-12 border border-white/25 bg-transparent px-6 text-base text-white hover:bg-white/10"
              >
                <BookOpen className="h-4 w-4" aria-hidden /> Testlarni ko&apos;rish
              </Link>
            </div>
          </div>

          <div className="relative">
            <Image
              src="/images/about-hero.jpg"
              alt="UPscore ta'lim markazi binosi"
              width={972}
              height={503}
              priority
              sizes="(min-width: 1024px) 700px, 100vw"
              className="w-full rounded-3xl object-cover shadow-[0_30px_80px_-30px_rgba(1,101,254,0.7)]"
            />
            {/* Fades the left edge of the render into the page background. */}
            <div
              className="pointer-events-none absolute inset-y-0 left-0 hidden w-1/4 rounded-l-3xl bg-gradient-to-r from-[#050E2B] to-transparent lg:block"
              aria-hidden
            />
          </div>
        </div>

        <div className="mx-auto max-w-[1320px] px-4 sm:px-6">
          <dl className="grid grid-cols-2 gap-x-4 gap-y-5 rounded-3xl border border-white/10 bg-[#0C1B46] px-4 py-5 sm:gap-6 sm:px-6 sm:py-6 lg:grid-cols-3 lg:px-8">
            {items.map(({ icon: IconComponent, label, value }, index) => (
              <Reveal key={label} delay={index * 90} className="flex items-center gap-3 sm:gap-4">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#14295F] text-[#5B9CFF] sm:h-14 sm:w-14">
                  <IconComponent className="h-5 w-5 sm:h-6 sm:w-6" aria-hidden />
                </span>
                <div>
                  <dt className="sr-only">{label}</dt>
                  <dd className="text-2xl font-bold tracking-tight">
                    <CountUp value={value} ready={ready} />
                  </dd>
                  <dd className="text-xs text-white/60 sm:text-sm">{label}</dd>
                </div>
              </Reveal>
            ))}
          </dl>
        </div>
      </section>

      {/* Story */}
      <section id="hikoya" className="mx-auto max-w-[1320px] scroll-mt-20 px-4 py-20 sm:px-6">
        <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)]">
          <Reveal>
            <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3.5 py-1.5 text-sm font-medium text-[#7FB0FF]">
              <Target className="h-4 w-4" aria-hidden />
              Bizning hikoyamiz
            </span>
            <h2 className="mt-5 text-3xl font-bold tracking-tight sm:text-4xl">
              Nega <span className="text-[#3B8CFF]">UPscore?</span>
            </h2>
            <p className="mt-4 leading-relaxed text-white/70">
              Zamonaviy ta&apos;lim texnologiyalari va haqiqiy imtihon formatlariga asoslangan
              platforma orqali biz o&apos;quvchilarga o&apos;z maqsadlariga ishonch bilan yetib
              borishga yordam beramiz.
            </p>
          </Reveal>

          {/* force-dark: the shared card and neon tokens follow the page
              theme, but this page is always dark. */}
          <div className="force-dark grid gap-4 sm:grid-cols-3">
            {WHY.map(({ icon: IconComponent, tint, accent, title, body }, index) => (
              <Reveal key={title} delay={index * 90}>
                <article
                  tabIndex={0}
                  className={`card neon-card focusable group h-full cursor-default p-6 ${accent}`}
                >
                  <span
                    className={`neon-chip flex h-12 w-12 items-center justify-center rounded-full ${tint}`}
                  >
                    <IconComponent className="h-5 w-5" aria-hidden />
                  </span>
                  <h3 className="neon-title mt-5 font-semibold text-ink">{title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-muted">{body}</p>
                </article>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      <PricingSection dark onSelect={onChoosePlan} />

      {/* Call to action */}
      <section className="mx-auto mt-16 max-w-[1320px] px-4 pb-20 sm:px-6">
        <Reveal className="relative isolate overflow-hidden rounded-3xl border border-white/10 bg-gradient-to-br from-[#0C1B46] to-[#0A3282] px-6 py-12 text-center sm:px-12">
          <FloatingIcons />
          <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">
            Birinchi testni bugun yeching
          </h2>
          <p className="mx-auto mt-3 max-w-lg text-white/70">
            Qancha erta boshlasangiz, imtihon kunigacha shuncha ko&apos;p mashq qilasiz.
          </p>
          <button
            type="button"
            onClick={onStart}
            className="btn focusable mt-7 h-12 bg-white px-7 text-base text-[#0A3282] hover:bg-white/90"
          >
            Bepul boshlash
          </button>
        </Reveal>
      </section>
    </div>
  );
}
