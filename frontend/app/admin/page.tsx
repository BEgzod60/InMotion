"use client";

import Link from "next/link";
import {
  Activity,
  ArrowRight,
  CheckCircle2,
  ClipboardList,
  FilePlus2,
  FolderPlus,
  PlayCircle,
  Sparkles,
  Users,
  UserPlus,
} from "lucide-react";
import { AdminPage } from "@/components/admin/AdminPage";
import { CountUp } from "@/components/ui/CountUp";
import { Skeleton } from "@/components/ui/Skeleton";
import { adminAudit, adminDashboard } from "@/lib/adminCatalogApi";
import { describeAction, timeAgo } from "@/lib/auditLabels";
import { useAsync } from "@/lib/hooks/useAsync";
import { useCurrentUser } from "@/lib/hooks/useCurrentUser";

const QUICK_ACTIONS = [
  { href: "/admin/tests", icon: FilePlus2, label: "Yangi imtihon", hint: "Test yaratish va savol qo'shish", tint: "tint-blue", adminOnly: false },
  { href: "/admin/imports", icon: Sparkles, label: "AI import", hint: "Word fayldan savollarni olish", tint: "tint-violet", adminOnly: false },
  { href: "/admin/categories", icon: FolderPlus, label: "Bo'limlar", hint: "Yangi bo'lim (yo'nalish) qo'shish", tint: "tint-pink", adminOnly: true },
  { href: "/admin/plans", icon: ClipboardList, label: "Obuna tariflari", hint: "Narx va imkoniyatlar", tint: "tint-amber", adminOnly: true },
  { href: "/admin/users", icon: Users, label: "Foydalanuvchilar", hint: "Rollarni boshqarish", tint: "tint-green", adminOnly: true },
];

export default function AdminDashboardPage() {
  const me = useCurrentUser();
  const isAdmin = me?.role === "admin";

  // Both endpoints are admin-only; a content editor gets the quick actions only.
  const stats = useAsync(() => (isAdmin ? adminDashboard.get() : Promise.resolve(null)), [isAdmin]);
  const activity = useAsync(() => (isAdmin ? adminAudit.list({ limit: 8 }) : Promise.resolve([])), [isAdmin]);

  const data = stats.data;
  const cards = [
    { label: "Jami foydalanuvchilar", value: data?.users_total, icon: Users, tint: "tint-blue" },
    { label: "Bugun ro'yxatdan o'tgan", value: data?.signups_today, icon: UserPlus, tint: "tint-green" },
    { label: "Bugun boshlangan testlar", value: data?.mocks_started_today, icon: PlayCircle, tint: "tint-violet" },
    { label: "Bugun tugatilgan testlar", value: data?.mocks_completed_today, icon: CheckCircle2, tint: "tint-amber" },
    { label: "Jami urinishlar", value: data?.attempts_total, icon: Activity, tint: "tint-pink" },
    { label: "Nashr qilingan imtihonlar", value: data?.tests_published, icon: ClipboardList, tint: "tint-blue" },
  ];

  const waiting = (data?.tests_draft ?? 0) + (data?.tests_review ?? 0);

  return (
    <AdminPage
      icon="Home"
      title={`Salom, ${me?.name?.split(" ")[0] ?? "admin"}!`}
      description="Platformaning bugungi holati va tezkor harakatlar."
      error={stats.error}
    >
      {isAdmin && (
        <section aria-label="Statistika" className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
          {cards.map(({ label, value, icon: IconComponent, tint }) => (
            <div key={label} className="card flex items-center gap-5 p-6">
              <span className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl ${tint}`}>
                <IconComponent className="h-7 w-7" aria-hidden />
              </span>
              <div>
                <p className="text-base text-muted">{label}</p>
                <p className="text-4xl font-extrabold tracking-tight text-ink">
                  {stats.loading ? <Skeleton className="mt-1 h-9 w-16" /> : <CountUp value={value ?? 0} />}
                </p>
              </div>
            </div>
          ))}
        </section>
      )}

      {isAdmin && waiting > 0 && (
        <Link
          href="/admin/tests"
          className="card-interactive focusable mt-6 flex flex-wrap items-center gap-4 border-[#F5B731]/50 p-5"
        >
          <span className="tint-amber flex h-12 w-12 items-center justify-center rounded-2xl">
            <ClipboardList className="h-6 w-6" aria-hidden />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-lg font-bold text-ink">
              {waiting} ta imtihon nashrni kutmoqda
            </span>
            <span className="block text-base text-muted">
              {data?.tests_draft} ta qoralama · {data?.tests_review} ta ko&apos;rib chiqilmoqda
            </span>
          </span>
          <ArrowRight className="h-5 w-5 text-muted" aria-hidden />
        </Link>
      )}

      <section className={isAdmin ? "mt-12" : ""}>
        <h2 className="mb-5 text-xl font-bold text-ink">Tezkor harakatlar</h2>
        <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-5">
          {QUICK_ACTIONS.filter((a) => !a.adminOnly || isAdmin).map(({ href, icon: IconComponent, label, hint, tint }) => (
            <Link key={href} href={href} className="card-interactive focusable group flex items-start gap-4 p-6">
              <span className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl ${tint}`}>
                <IconComponent className="h-6 w-6" aria-hidden />
              </span>
              <span className="min-w-0">
                <span className="block text-lg font-bold text-ink">{label}</span>
                <span className="mt-0.5 block text-base text-muted">{hint}</span>
              </span>
            </Link>
          ))}
        </div>
      </section>

      {isAdmin && (
        <section className="mt-12">
          <div className="mb-5 flex items-center justify-between">
            <h2 className="text-xl font-bold text-ink">So&apos;nggi harakatlar</h2>
            <Link href="/admin/audit" className="focusable flex items-center gap-1.5 text-base font-semibold text-primary hover:text-primary-soft">
              Hammasi <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
          <div className="card divide-y divide-line">
            {activity.loading && <Skeleton className="m-5 h-24" />}
            {!activity.loading && (activity.data ?? []).length === 0 && (
              <p className="p-6 text-base text-muted">Hali harakat yo&apos;q.</p>
            )}
            {(activity.data ?? []).map((entry) => (
              <div key={entry.id} className="flex flex-wrap items-center justify-between gap-3 px-6 py-4">
                <p className="text-base text-ink">
                  <strong className="font-semibold">{entry.actor_name ?? "Noma'lum"}</strong>{" "}
                  <span className="text-muted">{describeAction(entry.action).toLowerCase()}</span>
                </p>
                <span className="text-sm text-muted">{timeAgo(entry.created_at)}</span>
              </div>
            ))}
          </div>
        </section>
      )}
    </AdminPage>
  );
}
