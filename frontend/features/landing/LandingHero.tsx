"use client";

import Image from "next/image";
import Link from "next/link";
import {
  ArrowRight,
  BadgeCheck,
  ClipboardCheck,
  GraduationCap,
  PlayCircle,
  TrendingUp,
} from "lucide-react";
import type { PublicReview } from "@/lib/reviewApi";
import { RotatingWord } from "./RotatingWord";
import { TestimonialCarousel } from "./TestimonialCarousel";

// Subjects the headline cycles through. Add a direction here and it joins
// the rotation.
const SUBJECTS = [
  "Math",
  "SAT Digital",
  "Matematika",
  "IELTS",
  "Tarix",
  "Tillar",
  "Fizika",
  "Kimyo",
  "Biologiya",
  "Ona tili",
  "Milliy sertifikat",
];

const HIGHLIGHTS = [
  { icon: ClipboardCheck, title: "Sifatli testlar", body: "Haqiqiy formatda" },
  { icon: GraduationCap, title: "Batafsil tahlil", body: "Har bir savol izohi bilan" },
  { icon: TrendingUp, title: "Shaxsiy progress", body: "Natijalaringizni kuzating" },
  { icon: BadgeCheck, title: "Sertifikat", body: "Yutuqlaringizni tasdiqlang" },
];

export function LandingHero({
  onStart,
  reviews,
  reviewsLoading,
}: {
  onStart: () => void;
  reviews: PublicReview[];
  reviewsLoading: boolean;
}) {
  return (
    <section className="relative isolate overflow-hidden bg-navy">
      {/* Same photograph as the dashboard hero, so the landing and the
          signed-in entry point read as one product. */}
      <Image
        src="/images/hero-bg.png"
        alt=""
        fill
        priority
        sizes="100vw"
        className="-z-20 animate-ken-burns object-cover object-center"
      />
      {/* Royal-blue wash over the photo keeps the headline readable no
          matter how bright the image is at a given breakpoint. It is opaque
          on the left, where the text sits, and thins out towards 75%/30% so
          the photograph still shows through on the right. */}
      <div
        className="absolute inset-0 -z-10 bg-[radial-gradient(1200px_600px_at_75%_30%,rgba(21,101,232,0.45)_0%,rgba(10,53,127,0.82)_45%,rgba(3,27,83,0.95)_100%)]"
        aria-hidden
      />

      <div className="mx-auto grid max-w-[1320px] items-center gap-10 px-4 pb-16 pt-12 sm:px-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] lg:gap-6 lg:pb-24 lg:pt-16">
        <div className="relative z-10 max-w-xl">
          <span className="inline-flex animate-rise-in items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3.5 py-1.5 text-sm font-medium text-white backdrop-blur">
            <GraduationCap className="h-4 w-4" aria-hidden />
            Kelajagingiz biz bilan boshlanadi
          </span>

          <h1
            className="mt-5 animate-rise-in text-4xl font-extrabold leading-[1.08] tracking-tight text-white sm:text-5xl lg:text-[3.4rem]"
            style={{ animationDelay: "90ms" }}
          >
            Biz bilan birga
            <br />
            <RotatingWord
              words={SUBJECTS}
              className="my-1.5 -rotate-1 rounded-2xl bg-gradient-to-r from-[#0165FE] to-[#6D4AEC] px-4 py-0.5 text-white shadow-[0_10px_34px_-8px_rgba(1,101,254,0.9)] ring-1 ring-white/30"
            />
            <br />
            bo&apos;yicha bilimingizni tekshirib ko&apos;ring!
          </h1>

          <p
            className="mt-5 max-w-md animate-rise-in text-base leading-relaxed text-white/80"
            style={{ animationDelay: "180ms" }}
          >
            SAT, IELTS, Milliy sertifikat va boshqa imtihonlarga bitta platformada
            tayyorlaning.
          </p>

          <div
            className="mt-8 flex animate-rise-in flex-col gap-3 sm:flex-row"
            style={{ animationDelay: "270ms" }}
          >
            <button
              type="button"
              onClick={onStart}
              className="btn-primary focusable group h-12 px-6 text-base hover:-translate-y-0.5 hover:shadow-lift"
            >
              Tayyorgarlikni boshlash
              <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
            </button>
            <Link
              href="/app/about"
              className="btn focusable h-12 border border-white/30 bg-white/10 px-6 text-base text-white backdrop-blur hover:bg-white/20"
            >
              <PlayCircle className="h-4 w-4" />
              Platforma haqida
            </Link>
          </div>

          <ul className="mt-10 grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-4 lg:gap-x-4">
            {HIGHLIGHTS.map(({ icon: IconComponent, title, body }, index) => (
              <li
                key={title}
                className="group flex animate-rise-in items-start gap-2.5"
                style={{ animationDelay: `${360 + index * 80}ms` }}
              >
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white/15 text-white backdrop-blur transition-colors duration-200 group-hover:bg-white/25">
                  <IconComponent className="h-[18px] w-[18px]" aria-hidden />
                </span>
                <span className="min-w-0">
                  <span className="block text-sm font-semibold text-white">{title}</span>
                  <span className="block text-xs text-white/70">{body}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>

        <TestimonialCarousel reviews={reviews} loading={reviewsLoading} onStart={onStart} />
      </div>
    </section>
  );
}
