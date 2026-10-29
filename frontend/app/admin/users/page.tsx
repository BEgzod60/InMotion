"use client";

import { useState } from "react";
import { AdminPage, inputClass } from "@/components/admin/AdminPage";
import { Skeleton } from "@/components/ui/Skeleton";
import { AdminApiError } from "@/lib/adminApi";
import { adminUsers } from "@/lib/adminCatalogApi";
import { useAsync } from "@/lib/hooks/useAsync";

const ROLES = [
  { value: "student", label: "O'quvchi" },
  { value: "teacher", label: "Ustoz" },
  { value: "content_editor", label: "Kontent muharriri" },
  { value: "admin", label: "Administrator" },
];

export default function AdminUsersPage() {
  const [search, setSearch] = useState("");
  const [role, setRole] = useState("");
  const [error, setError] = useState<string | null>(null);
  const list = useAsync(() => adminUsers.list({ q: search, role }), [search, role]);

  async function setUserRole(id: string, nextRole: string) {
    setError(null);
    try {
      await adminUsers.setRole(id, nextRole);
      list.reload();
    } catch (e) {
      setError(e instanceof AdminApiError ? e.message : "Rolni o'zgartirib bo'lmadi");
    }
  }

  return (
    <AdminPage
      icon="Target"
      title="Foydalanuvchilar"
      description="Rollar va o'quvchi faolligi. Har bir rol o'zgarishi audit jurnaliga yoziladi."
      error={error}
    >
      <div className="mb-5 flex flex-wrap gap-3">
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Ism yoki email bo'yicha qidirish"
          aria-label="Foydalanuvchi qidirish"
          className={`${inputClass} min-w-[240px] flex-1`}
        />
        <select
          value={role}
          onChange={(e) => setRole(e.target.value)}
          aria-label="Rol bo'yicha filtr"
          className={inputClass}
        >
          <option value="">Barcha rollar</option>
          {ROLES.map((r) => (
            <option key={r.value} value={r.value}>
              {r.label}
            </option>
          ))}
        </select>
      </div>

      {list.loading ? (
        <Skeleton className="h-64 w-full rounded-2xl" />
      ) : (
        <div className="card overflow-x-auto">
          <table className="w-full min-w-[720px] text-sm">
            <thead>
              <tr className="border-b border-line text-left text-xs uppercase tracking-wide text-muted">
                <th scope="col" className="px-4 py-3 font-semibold">Foydalanuvchi</th>
                <th scope="col" className="px-4 py-3 font-semibold">Rol</th>
                <th scope="col" className="px-4 py-3 font-semibold">Urinishlar</th>
                <th scope="col" className="px-4 py-3 font-semibold">Eng yaxshi ball</th>
                <th scope="col" className="px-4 py-3 font-semibold">Ro&apos;yxatdan o&apos;tgan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {(list.data ?? []).map((user) => (
                <tr key={user.id} className="hover:bg-card-hover">
                  <td className="px-4 py-3">
                    <p className="font-medium text-ink">{user.name ?? "—"}</p>
                    <p className="text-xs text-muted">{user.email ?? user.id.slice(0, 8)}</p>
                  </td>
                  <td className="px-4 py-3">
                    <select
                      value={user.role}
                      onChange={(e) => setUserRole(user.id, e.target.value)}
                      aria-label={`${user.name ?? "foydalanuvchi"} roli`}
                      className={`${inputClass} h-9`}
                    >
                      {ROLES.map((r) => (
                        <option key={r.value} value={r.value}>
                          {r.label}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="px-4 py-3 text-muted">
                    {user.completed_count} / {user.attempts_count}
                  </td>
                  <td className="px-4 py-3 font-semibold text-primary">{user.best_score ?? "—"}</td>
                  <td className="px-4 py-3 text-muted">
                    {new Date(user.created_at).toLocaleDateString("uz-UZ")}
                  </td>
                </tr>
              ))}
              {(list.data ?? []).length === 0 && (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-muted">
                    Foydalanuvchi topilmadi.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </AdminPage>
  );
}
