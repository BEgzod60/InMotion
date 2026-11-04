"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, usePathname, useRouter } from "next/navigation";
import { Bell, CalendarClock, ClipboardList, FolderKanban, GraduationCap, LayoutDashboard, Megaphone, Menu, Settings, TrendingUp, UserCog, Users, X, BarChart3, CreditCard, ShieldCheck } from "lucide-react";
import { CenterProvider } from "@/components/education/CenterContext";
import { CenterLogo, ErrorBox, ROLE_KEY } from "@/components/education/ui";
import { useLanguage } from "@/components/providers/LanguageProvider";
import type { MessageKey } from "@/lib/i18n/messages";
import { eduApi, errorText, type MyCenter } from "@/lib/educationApi";
import { ApiError } from "@/lib/studentApi";

const STAFF = ["owner", "admin", "teacher", "group_manager"];
const CONTENT = ["owner", "admin", "teacher"];
const NAV = [
  { slug: "", label: "edu.nav.dashboard" as MessageKey, icon: LayoutDashboard, roles: STAFF },
  { slug: "students", label: "edu.nav.students" as MessageKey, icon: Users, roles: STAFF },
  { slug: "teachers", label: "edu.tc.title" as MessageKey, icon: UserCog, roles: ["owner", "admin"] },
  { slug: "groups", label: "edu.nav.groups" as MessageKey, icon: FolderKanban, roles: STAFF },
  { slug: "tests", label: "edu.nav.tests" as MessageKey, icon: ClipboardList, roles: CONTENT },
  { slug: "exams", label: "edu.nav.exams" as MessageKey, icon: CalendarClock, roles: CONTENT },
  { slug: "results", label: "edu.nav.results" as MessageKey, icon: BarChart3, roles: STAFF },
  { slug: "analytics", label: "edu.nav.analytics" as MessageKey, icon: TrendingUp, roles: STAFF },
  { slug: "announcements", label: "edu.nav.news" as MessageKey, icon: Megaphone, roles: STAFF },
  { slug: "parents", label: "edu.nav.parents" as MessageKey, icon: ShieldCheck, roles: STAFF },
  { slug: "billing", label: "edu.nav.billing" as MessageKey, icon: CreditCard, roles: ["owner", "admin"] },
  { slug: "settings", label: "edu.nav.settings" as MessageKey, icon: Settings, roles: ["owner"] },
];

// Notifications are account-wide (the bell), not per center: a plain shortcut.
const NOTIFICATIONS = { href: "/app/notifications", label: "edu.nav.notifications" as MessageKey, icon: Bell };

export default function ManageLayout({ children }: { children: React.ReactNode }) {
  const { t } = useLanguage();
  const { centerId } = useParams<{ centerId: string }>();
  const pathname = usePathname();
  const router = useRouter();
  const [center, setCenter] = useState<MyCenter | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    eduApi
      .center(centerId)
      .then((c) => {
        // Students have no admin panel; their view is /education/<id>.
        if (c.my_role === "student") router.replace(`/education/${centerId}`);
        else setCenter(c);
      })
      .catch((e) => setError(e instanceof ApiError && e.status === 404 ? t("edu.nav.notFound") : errorText(e)));
  }, [centerId, router, t]);

  useEffect(() => setOpen(false), [pathname]);

  if (error) {
    return (
      <div className="mx-auto max-w-xl pt-8">
        <ErrorBox message={error} />
        <Link href="/education" className="btn-ghost focusable">{t("edu.nav.backToMine")}</Link>
      </div>
    );
  }
  if (!center) return <div className="skeleton h-96 w-full" />;

  const base = `/education/manage/${centerId}`;
  const items = NAV.filter((n) => n.roles.includes(center.my_role));
  const isActive = (slug: string) => (slug === "" ? pathname === base : pathname.startsWith(`${base}/${slug}`));

  const nav = (
    <nav aria-label={t("edu.nav.sections")} className="space-y-1">
      {items.map(({ slug, label, icon: Icon }) => (
        <Link
          key={slug}
          href={slug ? `${base}/${slug}` : base}
          aria-current={isActive(slug) ? "page" : undefined}
          className={`edu-nav-link focusable flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-all duration-200 hover:translate-x-0.5 ${
            isActive(slug) ? "bg-primary-tint text-primary" : "text-muted hover:bg-card-hover hover:text-ink"
          }`}
        >
          <Icon className="h-[18px] w-[18px]" /> {t(label)}
        </Link>
      ))}
      <Link href={NOTIFICATIONS.href} className="edu-nav-link focusable flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium text-muted transition-all duration-200 hover:translate-x-0.5 hover:bg-card-hover hover:text-ink">
        <NOTIFICATIONS.icon className="h-[18px] w-[18px]" /> {t(NOTIFICATIONS.label)}
      </Link>
    </nav>
  );

  return (
    <CenterProvider value={center}>
      <div className="mx-auto flex w-full max-w-[1300px] gap-6">
        <aside className="hidden w-60 shrink-0 lg:block">
          <div className="card sticky top-24 p-4">
            <div className="mb-4 flex items-center gap-3 border-b border-line pb-4">
              <CenterLogo src={center.logo_url} name={center.name} size={44} />
              <div className="min-w-0">
                <p className="truncate font-bold text-ink">{center.name}</p>
                <p className="text-xs text-muted">{t(ROLE_KEY[center.my_role])}</p>
              </div>
            </div>
            {nav}
            <Link href="/education" className="focusable mt-4 flex items-center gap-2 border-t border-line px-3.5 pt-4 text-sm text-muted hover:text-primary">
              <GraduationCap className="h-4 w-4" /> {t("edu.nav.allCenters")}
            </Link>
          </div>
        </aside>

        <div className="min-w-0 flex-1">
          <div className="card mb-4 flex items-center justify-between px-4 py-3 lg:hidden">
            <div className="flex min-w-0 items-center gap-3">
              <CenterLogo src={center.logo_url} name={center.name} size={36} />
              <p className="truncate font-bold text-ink">{center.name}</p>
            </div>
            <button type="button" aria-label={t("edu.nav.sectionsBtn")} aria-expanded={open} onClick={() => setOpen((v) => !v)} className="focusable rounded-lg p-2 text-muted hover:bg-card-hover">
              {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
          {open && <div className="card mb-4 p-3 lg:hidden">{nav}</div>}
          <div key={pathname} className="edu-rise">{children}</div>
        </div>
      </div>
    </CenterProvider>
  );
}
