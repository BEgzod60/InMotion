"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import Link from "next/link";
import { getToken, logout } from "@/lib/adminApi";

const NAV = [
  { href: "/admin", label: "Bosh sahifa" },
  { href: "/admin/tests", label: "Testlar" },
  { href: "/admin/questions", label: "Savollar banki" },
  { href: "/admin/imports", label: "AI import" },
  { href: "/admin/settings", label: "Sozlamalar" },
];

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  const pathname = usePathname();
  const router = useRouter();
  const isLogin = pathname === "/admin/login";

  useEffect(() => {
    if (isLogin) {
      setReady(true);
      return;
    }
    if (!getToken()) {
      router.replace("/admin/login");
      return;
    }
    setReady(true);
  }, [isLogin, router]);

  if (!ready) return null;
  if (isLogin) return <>{children}</>;

  return (
    <div className="flex min-h-screen">
      <aside className="flex w-56 flex-col gap-1 border-r border-gray-200 p-4">
        <div className="mb-4 text-lg font-semibold">UPscore Admin</div>
        {NAV.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            className="rounded px-2 py-1.5 text-sm text-gray-700 hover:bg-gray-100"
          >
            {item.label}
          </Link>
        ))}
        <button
          onClick={async () => {
            await logout();
            router.replace("/admin/login");
          }}
          className="mt-auto rounded px-2 py-1.5 text-left text-sm text-red-600 hover:bg-red-50"
        >
          Chiqish
        </button>
      </aside>
      <main className="flex-1 p-8">{children}</main>
    </div>
  );
}
