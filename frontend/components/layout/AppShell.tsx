"use client";

import { useCallback, useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { AppHeader } from "@/components/layout/AppHeader";
import { SiteFooter } from "@/features/landing/SiteFooter";
import { catalogApi } from "@/lib/catalogApi";
import { CurrentUserProvider } from "@/lib/hooks/useCurrentUser";
import { api, ApiError, type UserOut } from "@/lib/studentApi";
import { initMiniApp } from "@/lib/telegram";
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
  const router = useRouter();
  const pathname = usePathname();
  const [user, setUser] = useState<UserOut | null>(null);
  const [items, setItems] = useState<NavItem[]>([]);
  const [navLoading, setNavLoading] = useState(true);
  const [ready, setReady] = useState(false);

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

  useEffect(() => {
    initMiniApp();
    load()
      .then(() => setReady(true))
      .catch((e: unknown) => {
        if (e instanceof ApiError && e.status === 401) {
          bounceToLanding();
          return;
        }
        // The catalog is the only soft dependency; a failure there still
        // leaves the page usable, just without the dynamic menu.
        setNavLoading(false);
        setReady(true);
      });
  }, [load, bounceToLanding]);

  if (!ready) {
    return (
      <div className="min-h-screen bg-bg p-6">
        <div className="skeleton h-64 w-full rounded-3xl" />
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col bg-bg pb-16 lg:pb-0">
      <AppHeader items={items} loading={navLoading} user={user} />
      <main className="mx-auto w-full max-w-[1320px] flex-1 px-4 pb-20 pt-10 sm:px-6">
        <CurrentUserProvider value={user}>{children}</CurrentUserProvider>
      </main>
      <SiteFooter />
    </div>
  );
}
