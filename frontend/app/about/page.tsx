"use client";

import { Suspense, useCallback, useState } from "react";
import { AuthModal } from "@/features/auth/AuthModal";
import { AboutContent } from "@/features/about/AboutContent";
import { SiteFooter } from "@/features/landing/SiteFooter";
import { SiteHeader } from "@/features/landing/SiteHeader";

/** Public "Biz haqimizda" page: same header and footer as the landing page. */
export default function AboutPage() {
  const [authOpen, setAuthOpen] = useState(false);
  const openAuth = useCallback(() => setAuthOpen(true), []);

  return (
    <div className="flex min-h-screen flex-col bg-bg">
      <SiteHeader onSignIn={openAuth} />
      <main className="flex-1">
        <Suspense fallback={null}>
          <AboutContent onStart={openAuth} />
        </Suspense>
      </main>
      <SiteFooter onSignIn={openAuth} />
      <AuthModal open={authOpen} onClose={() => setAuthOpen(false)} next="/app" initialError={null} />
    </div>
  );
}
