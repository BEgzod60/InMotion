"use client";

import Image from "next/image";
import Link from "next/link";
import { Award, Crown, Flame, LineChart, Settings } from "lucide-react";
import { CountUp } from "@/components/ui/CountUp";
import type { UserOut } from "@/lib/studentApi";
import type { DashboardStats } from "@/types/catalog";

const ROLE_LABEL: Record<string, string> = {
  student: "O'quvchi",
  teacher: "Ustoz",
  content_editor: "Kontent muharriri",
  admin: "Administrator",
};

/** Navy profile hero: avatar, identity, quick actions and live counters. */
export function ProfileHero({
  user,
  stats,
  statsLoading,
}: {
  user: UserOut | null;
  stats: DashboardStats | null;
  statsLoading: boolean;
}) {
  const name = user?.name?.trim() || "Foydalanuvchi";
  const initial = name.charAt(0).toUpperCase();

  return (
    <section className="relative isolate overflow-hidden rounded-3xl bg-navy">
      <Image
        src="/images/hero-bg.png"
        alt=""
        fill
        priority
        sizes="(max-width: 1024px) 100vw, 1200px"
        className="-z-20 animate-ken-burns object-cover object-center"
      />
      <div
        className="absolute inset-0 -z-10 bg-[radial-gradient(1000px_520px_at_85%_10%,rgba(21,101,232,0.45)_0%,rgba(10,53,127,0.86)_48%,rgba(3,27,83,0.96)_100%)]"
        aria-hidden
      />

      <div className="grid items-center gap-4 px-4 py-5 sm:gap-8 sm:px-10 sm:py-10 lg:grid-cols-[minmax(0,1fr)_auto] lg:py-12">
        <div className="flex animate-rise-in items-center gap-4 sm:gap-6">
          {user?.avatar_url ? (
            <Image
              src={user.avatar_url}
              alt=""
              width={96}
              height={96}
              unoptimized
              className="h-16 w-16 shrink-0 rounded-2xl object-cover ring-2 sm:h-24 sm:w-24 sm:rounded-3xl sm:ring-4 ring-white/30"
            />
          ) : (
            <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#0165FE] to-[#8B5CF6] text-2xl font-extrabold text-white shadow-[0_10px_40px_-8px_rgba(1,101,254,0.9)] ring-2 sm:h-24 sm:w-24 sm:rounded-3xl sm:text-4xl sm:ring-4 ring-white/30">
              {initial}
            </span>
          )}

          <div className="min-w-0">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-3 py-1 text-xs font-semibold text-white backdrop-blur">
              <Crown className="h-3.5 w-3.5 text-gold" aria-hidden />
              {ROLE_LABEL[user?.role ?? "student"] ?? user?.role}
            </span>
            <h1 className="mt-1 truncate text-xl font-extrabold tracking-tight text-white sm:mt-2 sm:text-4xl">
              {name}
            </h1>
            {user?.email && <p className="mt-1 truncate text-sm text-white/75">{user.email}</p>}

            <div className="mt-3 hidden flex-wrap gap-3 sm:mt-5 sm:flex">
              <Link
                href="/app/settings"
                className="btn focusable h-11 border border-white/30 bg-white/10 px-5 text-white backdrop-blur hover:bg-white/20"
              >
                <Settings className="h-4 w-4" />
                Sozlamalar
              </Link>
              <Link href="/app/results" className="btn-gold focusable h-11 px-5">
                <LineChart className="h-4 w-4" />
                Natijalarim
              </Link>
            </div>
          </div>
        </div>

        <div
          className="grid animate-fade-in grid-cols-2 gap-3 rounded-2xl border border-white/25 bg-[rgba(18,56,140,0.5)] p-3 backdrop-blur-xl sm:gap-4 sm:rounded-3xl sm:p-6"
          style={{ animationDelay: "200ms" }}
        >
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-white/15 text-sky sm:h-11 sm:w-11 sm:rounded-xl">
              <Award className="h-5 w-5" aria-hidden />
            </span>
            <span>
              <span className="block text-xl font-bold leading-tight text-white sm:text-2xl">
                <CountUp value={stats?.points ?? user?.points ?? 0} ready={!statsLoading} />
              </span>
              <span className="block text-xs text-white/70">to&apos;plangan ball</span>
            </span>
          </div>
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-white/15 text-gold sm:h-11 sm:w-11 sm:rounded-xl">
              <Flame className="h-5 w-5 animate-wiggle" aria-hidden />
            </span>
            <span>
              <span className="block text-xl font-bold leading-tight text-white sm:text-2xl">
                <CountUp value={stats?.streak_days ?? 0} ready={!statsLoading} />
              </span>
              <span className="block text-xs text-white/70">kunlik streak</span>
            </span>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2 sm:hidden">
          <Link href="/app/settings" className="btn focusable h-10 border border-white/30 bg-white/10 text-white">
            <Settings className="h-4 w-4" />
            Sozlamalar
          </Link>
          <Link href="/app/results" className="btn-gold focusable h-10">
            <LineChart className="h-4 w-4" />
            Natijalarim
          </Link>
        </div>
      </div>
    </section>
  );
}
