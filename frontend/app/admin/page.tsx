"use client";

import { useEffect, useState } from "react";
import { adminFetch, AdminApiError } from "@/lib/adminApi";

interface Dashboard {
  users_total: number;
  signups_today: number;
  mocks_started_today: number;
  mocks_completed_today: number;
  attempts_total: number;
  tests_published: number;
}

export default function AdminDashboardPage() {
  const [data, setData] = useState<Dashboard | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    adminFetch<Dashboard>("/admin/dashboard")
      .then(setData)
      .catch((e: unknown) =>
        setError(e instanceof AdminApiError ? e.message : "Noma'lum xatolik")
      );
  }, []);

  if (error) return <p className="text-rose-300">{error}</p>;
  if (!data) return <p className="text-muted">Yuklanmoqda...</p>;

  const cards: [string, number][] = [
    ["Jami foydalanuvchilar", data.users_total],
    ["Bugun ro'yxatdan o'tganlar", data.signups_today],
    ["Bugun boshlangan mocklar", data.mocks_started_today],
    ["Bugun tugatilgan mocklar", data.mocks_completed_today],
    ["Jami urinishlar", data.attempts_total],
    ["Nashr qilingan testlar", data.tests_published],
  ];

  return (
    <div>
      <h1 className="mb-6 text-2xl font-bold tracking-tight text-ink">Bosh sahifa</h1>
      <div className="grid grid-cols-2 gap-4 md:grid-cols-3">
        {cards.map(([label, value]) => (
          <div key={label} className="card-interactive p-5">
            <div className="text-sm text-muted">{label}</div>
            <div className="mt-1 text-3xl font-bold text-primary">{value}</div>
          </div>
        ))}
      </div>
    </div>
  );
}
