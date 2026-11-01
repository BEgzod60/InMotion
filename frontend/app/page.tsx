"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  BarChart3,
  GraduationCap,
  Target,
  Users,
} from "lucide-react";
import { FloatingIcons } from "@/components/ui/FloatingIcons";
import { Reveal } from "@/components/ui/Reveal";
import { AuthModal } from "@/features/auth/AuthModal";
import { CategoryShowcase } from "@/features/landing/CategoryShowcase";
import { LandingHero } from "@/features/landing/LandingHero";
import { PricingSection } from "@/features/landing/PricingSection";
import { StatsStrip } from "@/features/landing/StatsStrip";
import { SiteFooter } from "@/features/landing/SiteFooter";
import { SiteHeader } from "@/features/landing/SiteHeader";
import { catalogApi } from "@/lib/catalogApi";
import { useAsync } from "@/lib/hooks/useAsync";
import { reviewApi } from "@/lib/reviewApi";
import { api } from "@/lib/studentApi";
import { getWebApp } from "@/lib/telegram";

const FEATURES = [
  {
    icon: Target,
    tint: "tint-blue", accent: "acc-blue",
    title: "Haqiqiy imtihon formatida",
    body: "Rasmiy imtihonlarga mos testlar va yangilangan savollar — taymer, asboblar va vaqt bosimi bilan.",
  },
  {
    icon: Users,
    tint: "tint-green", accent: "acc-green",
    title: "Professional ustozlar",
    body: "Tajribali o'qituvchilar va sifatli video darslar bilan bosqichma-bosqich tayyorgarlik.",
  },
  {
    icon: BarChart3,
    tint: "tint-violet", accent: "acc-violet",
    title: "Shaxsiy progress",
    body: "Natijalaringizni tahlil qiling va kuchsiz tomonlaringizni aniq ko'ring.",
  },
  {
    icon: GraduationCap,
    tint: "tint-amber", accent: "acc-amber",
    title: "Sertifikatlar",
    body: "Imtihonlarni muvaffaqiyatli tugatsangiz, yutug'ingizni tasdiqlovchi sertifikat olasiz.",
  },
];

function LandingContent() {
  const router = useRouter();
  const params = useSearchParams();
  const categories = useAsync(() => catalogApi.categories(), []);
  const stats = useAsync(() => catalogApi.stats(), []);
  const reviews = useAsync(() => reviewApi.list(), []);

  const [authOpen, setAuthOpen] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [next, setNext] = useState("/app");

  // A protected route bounces here with ?auth=1&next=…; a failed OAuth
  // round trip comes back with ?auth_error=…. Both reopen the modal — and
  // both are then stripped from the URL. Reading them on every render
  // instead would reopen the dialog on each reload and on every Back to
  // this page, long after the visitor dismissed it.
  useEffect(() => {
    const error = params.get("auth_error");
    if (params.get("auth") !== "1" && !error) return;

    setAuthError(error);
    setNext(params.get("next") ?? "/app");
    setAuthOpen(true);
    router.replace("/", { scroll: false });
  }, [params, router]);

  // A signed-in visitor has no reason to see the landing page: send them to
  // the app. They only land here again after logging out, when the session
  // cookies are gone and this check fails. `api` also rotates an expired
  // access cookie via the refresh cookie, so a returning user still counts.
  useEffect(() => {
    // Opened inside Telegram: the app signs the visitor in from initData.
    if (getWebApp()?.initData) {
      router.replace("/app");
      return;
    }
    let cancelled = false;
    api("/users/me")
      .then(() => {
        if (!cancelled) router.replace("/app");
      })
      .catch(() => {
        /* not signed in — stay on the landing page */
      });
    return () => {
      cancelled = true;
    };
  }, [router]);

  const openAuth = useCallback(() => {
    setAuthError(null);
    setAuthOpen(true);
  }, []);

  // A visitor picking a plan signs in first, then lands on the plans page.
  const choosePlan = useCallback(() => {
    setAuthError(null);
    setNext("/app/premium");
    setAuthOpen(true);
  }, []);

  return (
    <div className="flex min-h-screen flex-col bg-bg">
      <SiteHeader onSignIn={openAuth} />

      <main className="flex-1">
        <LandingHero
          onStart={openAuth}
          reviews={reviews.data ?? []}
          reviewsLoading={reviews.loading}
        />

        <CategoryShowcase categories={categories.data ?? []} loading={categories.loading} />

        <StatsStrip stats={stats.data} loading={stats.loading} />

        <section className="mx-auto mt-16 max-w-[1320px] px-4 sm:px-6">
          <Reveal className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-sm font-semibold text-primary">Nega UPscore?</p>
              <h2 className="mt-1 max-w-lg text-2xl font-bold leading-snug tracking-tight text-ink sm:text-[1.75rem]">
                Sizning muvaffaqiyatingiz uchun barcha imkoniyatlar
              </h2>
            </div>
          </Reveal>

          <div className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {FEATURES.map(({ icon: IconComponent, tint, accent, title, body }, index) => (
              <Reveal key={title} delay={index * 90}>
                <article
                  tabIndex={0}
                  className={`card neon-card focusable group h-full cursor-default p-6 ${accent}`}
                >
                  <span
                    className={`neon-chip flex h-11 w-11 items-center justify-center rounded-xl ${tint}`}
                  >
                    <IconComponent className="h-5 w-5" aria-hidden />
                  </span>
                  <h3 className="neon-title mt-4 font-semibold text-ink">{title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-muted">{body}</p>
                </article>
              </Reveal>
            ))}
          </div>
        </section>

        <PricingSection onSelect={choosePlan} />

        <section className="mx-auto mt-16 max-w-[1320px] px-4 pb-20 sm:px-6">
          <Reveal className="relative isolate overflow-hidden rounded-3xl bg-gradient-to-br from-[#3B82F6] via-[#5B6CF6] to-[#8B5CF6] px-6 py-12 text-center shadow-[0_24px_70px_-28px_rgba(91,108,246,0.75)] sm:px-12">
            {/* Soft glows in the corners give the flat gradient some depth. */}
            <div
              className="absolute -left-16 -top-20 -z-10 h-64 w-64 rounded-full bg-white/20 blur-3xl"
              aria-hidden
            />
            <FloatingIcons />
            <div
              className="absolute -bottom-24 -right-10 -z-10 h-72 w-72 rounded-full bg-[#22D3EE]/30 blur-3xl"
              aria-hidden
            />
            <h2 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">
              Birinchi testni bugun yeching
            </h2>
            <p className="mx-auto mt-3 max-w-lg text-white/85">
              Qancha erta boshlasangiz, imtihon kunigacha shuncha ko&apos;p mashq
              qilasiz. Birinchi mock bepul.
            </p>
            <button
              type="button"
              onClick={openAuth}
              className="btn focusable mt-7 h-12 bg-white px-7 text-base text-[#3B4FD8] shadow-lift hover:-translate-y-0.5 hover:bg-white/95"
            >
              Bepul boshlash
            </button>
          </Reveal>
        </section>
      </main>

      <SiteFooter onSignIn={openAuth} />

      <AuthModal
        open={authOpen}
        onClose={() => setAuthOpen(false)}
        next={next}
        initialError={authError}
      />
    </div>
  );
}

export default function LandingPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-bg" />}>
      <LandingContent />
    </Suspense>
  );
}
