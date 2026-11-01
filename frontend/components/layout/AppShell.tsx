"use client";

import { useLanguage } from "@/components/providers/LanguageProvider";
import { useCallback, useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { AppHeader } from "@/components/layout/AppHeader";
import { LoadingScreen } from "@/components/ui/LoadingScreen";
import { MobileTabBar } from "@/components/layout/MobileTabBar";
import { SiteFooter } from "@/features/landing/SiteFooter";
import { catalogApi } from "@/lib/catalogApi";
import { CurrentUserProvider } from "@/lib/hooks/useCurrentUser";
import { api, ApiError, type UserOut } from "@/lib/studentApi";
import { loginWithMiniApp } from "@/lib/authClient";
import { getWebApp, initMiniApp } from "@/lib/telegram";
import type { NavItem } from "@/types/catalog";

/**
 * Same chrome as the landing page: a sticky top bar with dropdown menus,
 * a centred 1320px content column, and the site footer. The menu rows come
 * from /catalog/navigation, so an admin-added category appears without a deploy.
 *
 * There is no login page to send an unauthenticated visitor to — they go
 * back to the landing page, which reopens the sign-in modal and remembers
 * where they were headed.
 */
export function AppShell({ children }: { children: React.ReactNode }) {
  const { t } = useLanguage();
  const router = useRouter();
  const pathname = usePathname();
  const [user, setUser] = useState<UserOut | null>(null);
  const [items, setItems] = useState<NavItem[]>([]);
  const [navLoading, setNavLoading] = useState(true);
  const [ready, setReady] = useState(false);
  const [miniAppFailed, setMiniAppFailed] = useState(false);

  const bounceToLanding = useCallback(() => {
    router.replace(`/?auth=1&next=${encodeURIComponent(pathname)}`);
  }, [router, pathname]);

  const load = useCallback(async () => {
    // The session is an HttpOnly cookie, so the only way to know whether
    // the visitor is signed in is to ask the API.
    const me = await api<UserOut>("/users/me");
    setUser(me);

    const nav = await catalogApi.navigation();
    setItems(nav.items);
    setNavLoading(false);
  }, []);

  // Inside Telegram, the native back button returns from any inner page.
  useEffect(() => {
    const back = getWebApp()?.BackButton;
    if (!back) return;
    if (pathname === "/app") {
      back.hide();
      return;
    }
    const onBack = () => router.back();
    back.show();
    back.onClick(onBack);
    return () => back.offClick(onBack);
  }, [pathname, router]);

  useEffect(() => {
    initMiniApp();
    // Inside Telegram the visitor is already authenticated: exchange the
    // signed initData for a session first, so /users/me below succeeds.
    const initData = getWebApp()?.initData;
    (initData ? loginWithMiniApp(initData).catch(() => undefined) : Promise.resolve())
      .then(load)
      .then(() => setReady(true))
      .catch((e: unknown) => {
        if (e instanceof ApiError && e.status === 401) {
          // Inside Telegram there is no sign-in page to fall back to.
          if (getWebApp()?.initData) {
            setMiniAppFailed(true);
            return;
          }
          bounceToLanding();
          return;
        }
        // The catalog is the only soft dependency; a failure there still
        // leaves the page usable, just without the dynamic menu.
        setNavLoading(false);
        setReady(true);
      });
  }, [load, bounceToLanding]);

  if (miniAppFailed) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-bg p-6 text-center">
        <p className="text-lg font-semibold text-ink">Telegram orqali kirib bo&apos;lmadi</p>
        <p className="text-sm text-muted">Botda /start yuboring va ilovani qaytadan oching.</p>
        <button type="button" onClick={() => window.location.reload()} className="btn-primary focusable">
          Qayta urinish
        </button>
      </div>
    );
  }

  if (!ready) {
    return <LoadingScreen detail={t("load.page")} />;
  }

  return (
    <div className="flex min-h-screen flex-col overflow-x-clip bg-bg">
      <AppHeader items={items} loading={navLoading} user={user} />
      <main className="mx-auto w-full max-w-[1500px] flex-1 px-4 pb-24 pt-4 sm:px-6  sm:pt-8 lg:pb-20 lg:pt-10">
        <CurrentUserProvider value={user}>{children}</CurrentUserProvider>
      </main>
      <div className="hidden lg:block">
        <SiteFooter />
      </div>
      <MobileTabBar />
    </div>
  );
}
