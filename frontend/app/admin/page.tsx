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

  if (error) return <p className="text-red-600">{error}</p>;
  if (!data) return <p className="text-gray-500">Yuklanmoqda...</p>;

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
      <h1 className="mb-6 text-2xl font-semibold">Bosh sahifa</h1>
      <div className="grid grid-cols-2 gap-4 md:grid-cols-3">
        {cards.map(([label, value]) => (
          <div key={label} className="rounded-lg border border-gray-200 p-4">
            <div className="text-sm text-gray-500">{label}</div>
            <div className="text-3xl font-semibold">{value}</div>
          </div>
        ))}
      </div>
    </div>
  );
}
