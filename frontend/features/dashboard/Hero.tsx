import Image from "next/image";
import Link from "next/link";
import { ArrowRight, PlayCircle } from "lucide-react";

/**
 * Full-width hero. The background is a real photograph, so the emerald
 * gradient over it does two jobs: it ties the image to the palette and it
 * guarantees the heading keeps its contrast wherever the image is light.
 */
export function Hero({ userName }: { userName?: string | null }) {
  return (
    <section className="relative isolate overflow-hidden rounded-3xl border border-line">
      {/* next/image, not a CSS background: the source is a ~2 MB PNG and
          this serves a resized WebP per breakpoint instead. */}
      <Image
        src="/images/hero-bg.png"
        alt=""
        fill
        priority
        sizes="(max-width: 1024px) 100vw, 1200px"
        className="-z-20 object-cover object-center"
      />
      <div
        className="absolute inset-0 -z-10 bg-gradient-to-r from-navy via-navy/90 to-navy/35"
        aria-hidden
      />

      <div className="relative max-w-2xl px-6 py-10 sm:px-10 sm:py-14 lg:py-16">
        {userName && (
          <span className="chip border-white/15 bg-white/10 text-white backdrop-blur">
            Xush kelibsiz, {userName}! 👋
          </span>
        )}
        <h1 className="mt-4 text-3xl font-extrabold leading-[1.12] tracking-tight text-white sm:text-4xl lg:text-5xl">
          Kelajagingiz sari birinchi qadamni{" "}
          <span className="text-primary">bugun</span> qo&apos;ying!
        </h1>
        <p className="mt-4 max-w-xl text-sm leading-relaxed text-white/80 sm:text-base">
          SAT, IELTS, Milliy sertifikat va boshqa imtihonlarga bitta platformada
          tayyorlaning.
        </p>
        <div className="mt-7 flex flex-col gap-3 sm:flex-row">
          <Link href="/app/tests" className="btn-gold focusable h-11 px-5">
            Tayyorgarlikni boshlash
            <ArrowRight className="h-4 w-4" />
          </Link>
          <Link
            href="/app/about"
            className="btn focusable h-11 border border-white/20 bg-white/10 px-5 text-white backdrop-blur hover:bg-white/20"
          >
            <PlayCircle className="h-4 w-4" />
            Platforma haqida
          </Link>
        </div>
      </div>
    </section>
  );
}
