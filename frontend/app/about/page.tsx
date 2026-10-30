"use client";

import { Suspense, useCallback, useState } from "react";
import { AuthModal } from "@/features/auth/AuthModal";
import { AboutContent } from "@/features/about/AboutContent";
import { SiteFooter } from "@/features/landing/SiteFooter";
import { SiteHeader } from "@/features/landing/SiteHeader";

/** Public "Biz haqimizda" page: same header and footer as the landing page. */
export default function AboutPage() {
  const [authOpen, setAuthOpen] = useState(false);
  const [next, setNext] = useState("/app");
  const openAuth = useCallback(() => {
    setNext("/app");
    setAuthOpen(true);
  }, []);
  // Picking a plan signs in first, then lands on the plans page.
  const choosePlan = useCallback(() => {
    setNext("/app/premium");
    setAuthOpen(true);
  }, []);

  return (
    <div className="flex min-h-screen flex-col bg-bg">
      <SiteHeader onSignIn={openAuth} />
      <main className="flex-1">
        <Suspense fallback={null}>
          <AboutContent onStart={openAuth} onChoosePlan={choosePlan} />
        </Suspense>
      </main>
      <SiteFooter onSignIn={openAuth} />
      <AuthModal open={authOpen} onClose={() => setAuthOpen(false)} next={next} initialError={null} />
    </div>
  );
}
