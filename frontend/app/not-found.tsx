"use client";

import { ArrowLeft, Home } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";

import { useLanguage } from "@/components/providers/LanguageProvider";

/** Shown by Next.js for every unknown URL: the mascot picture fills the whole screen. */
export default function NotFound() {
  const { t } = useLanguage();
  const router = useRouter();

  return (
    <main className="relative isolate flex min-h-screen w-full overflow-hidden bg-[#2E1065] text-white">
      {/* Full-bleed backdrop. Mobile keeps the mascot in view; wide screens show the whole scene. */}
      <Image
        src="/images/404-bg.webp"
        alt=""
        fill
        priority
        sizes="100vw"
        className="-z-10 object-cover object-[18%_50%] md:object-left"
      />
      {/* Darkens the lower part on phones so the text stays readable over the picture. */}
      <div className="absolute inset-0 -z-10 bg-gradient-to-t from-[#2E1065] via-[#2E1065]/60 to-transparent md:hidden" aria-hidden />

      <div className="ml-auto flex w-full flex-col items-center justify-end px-6 pb-12 text-center md:w-[52%] md:justify-center md:pb-0 md:pr-[6vw]">
        <p className="bg-gradient-to-b from-[#F0ABFC] to-[#2a8cff] bg-clip-text text-[7rem] font-black leading-none text-transparent drop-shadow-[0_0_28px_rgb(60_150_255/0.6)] sm:text-[10rem] lg:text-[13rem]">
          404
        </p>
        <h1 className="mt-1 text-3xl font-bold sm:text-4xl lg:text-5xl">{t("nf.title")}</h1>
        <p className="mt-3 max-w-md text-base leading-relaxed text-white/80 lg:text-lg">{t("nf.hint")}</p>
        <div className="mt-7 flex flex-wrap justify-center gap-3">
          <Link href="/" className="btn-primary focusable !px-6 !py-3 !text-base">
            <Home className="h-5 w-5" /> {t("nf.home")}
          </Link>
          <button type="button" onClick={() => router.back()} className="btn focusable border border-white/60 !px-6 !py-3 !text-base text-white hover:bg-white/10">
            <ArrowLeft className="h-5 w-5" /> {t("nf.back")}
          </button>
        </div>
      </div>
    </main>
  );
}
