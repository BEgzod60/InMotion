"use client";

import { useEffect, useState } from "react";
import { Search } from "lucide-react";
import { AdminPage, inputClass, tdClass, thClass } from "@/components/admin/AdminPage";
import { useConfirm, useToast } from "@/components/admin/AdminProviders";
import { LoadMore } from "@/components/admin/LoadMore";
import { EmptyState } from "@/components/ui/EmptyState";
import { Skeleton } from "@/components/ui/Skeleton";
import { errorMessage } from "@/lib/adminApi";
import { adminUsers, PAGE_SIZE } from "@/lib/adminCatalogApi";
import { useCurrentUser } from "@/lib/hooks/useCurrentUser";
import { usePaged } from "@/lib/hooks/usePaged";

const ROLES = [
  { value: "student", label: "O'quvchi" },
  { value: "teacher", label: "Ustoz" },
  { value: "content_editor", label: "Kontent muharriri" },
  { value: "admin", label: "Administrator" },
];

const ROLE_HELP = [
  { role: "admin", text: "Butun panelni boshqaradi: foydalanuvchilar, tariflar, sozlamalar." },
  { role: "content_editor", text: "Faqat testlar, savollar va AI import bilan ishlaydi." },
  { role: "teacher", text: "Ustoz — o'quvchilar bilan ishlaydi, panelga kira olmaydi." },
  { role: "student", text: "Oddiy o'quvchi." },
];

const roleLabel = (value: string) => ROLES.find((r) => r.value === value)?.label ?? value;

export default function AdminUsersPage() {
  const me = useCurrentUser();
  const toast = useToast();
  const confirm = useConfirm();

  const [text, setText] = useState("");
  const [search, setSearch] = useState("");
  const [role, setRole] = useState("");

  useEffect(() => {
    const timer = setTimeout(() => setSearch(text.trim()), 300);
    return () => clearTimeout(timer);
  }, [text]);

  const list = usePaged((offset) => adminUsers.list({ q: search, role, offset }), PAGE_SIZE, [search, role]);

  async function setUserRole(id: string, name: string | null, from: string, to: string) {
    // Roles decide who can enter this panel, so a change is always confirmed.
    const ok = await confirm({
      title: "Rolni o'zgartiramizmi?",
      message: `${name ?? "Foydalanuvchi"}: ${roleLabel(from)} → ${roleLabel(to)}.${
        to === "admin" ? " Administrator butun panelni boshqara oladi." : ""
      }`,
      confirmLabel: "O'zgartirish",
      danger: to === "admin" || from === "admin",
    });
    if (!ok) {
      list.reload(); // put the dropdown back to what the server has
      return;
    }
    try {
      await adminUsers.setRole(id, to);
      toast.success("Rol o'zgartirildi.");
    } catch (e) {
      toast.error(errorMessage(e, "Rolni o'zgartirib bo'lmadi"));
    }
    list.reload();
  }

  return (
    <AdminPage
      icon="Target"
      title="Foydalanuvchilar"
      description="Rollar va o'quvchi faolligi. Har bir rol o'zgarishi harakatlar jurnaliga yoziladi."
      error={list.error}
    >
      <div className="mb-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {ROLE_HELP.map((r) => (
          <div key={r.role} className="card p-4">
            <p className="font-semibold text-ink">{roleLabel(r.role)}</p>
            <p className="mt-1 text-sm text-muted">{r.text}</p>
          </div>
        ))}
      </div>

      <div className="mb-6 flex flex-wrap gap-3">
        <div className="relative min-w-[260px] flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
          <input
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Ism yoki email bo'yicha qidirish"
            aria-label="Foydalanuvchi qidirish"
            className={`${inputClass} w-full pl-10`}
          />
        </div>
        <select value={role} onChange={(e) => setRole(e.target.value)} aria-label="Rol bo'yicha" className={inputClass}>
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
      ) : list.items.length === 0 ? (
        <EmptyState icon="Target" title="Foydalanuvchi topilmadi" description="Boshqa so'z yoki rolni sinab ko'ring." />
      ) : (
        <div className="card overflow-x-auto">
          <table className="w-full min-w-[900px]">
            <thead>
              <tr className="border-b border-line">
                <th scope="col" className={thClass}>Foydalanuvchi</th>
                <th scope="col" className={thClass}>Rol</th>
                <th scope="col" className={thClass}>Admin huquqi</th>
                <th scope="col" className={thClass}>Urinishlar</th>
                <th scope="col" className={thClass}>Eng yaxshi ball</th>
                <th scope="col" className={thClass}>Ro&apos;yxatdan o&apos;tgan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {list.items.map((user) => {
                const isMe = user.id === me?.id;
                return (
                  <tr key={user.id} className="hover:bg-card-hover">
                    <td className={tdClass}>
                      <p className="flex items-center gap-2 font-semibold text-ink">
                        {user.name ?? "—"}
                        {isMe && (
                          <span className="rounded-full bg-primary-tint px-2 py-0.5 text-xs font-bold text-primary">Siz</span>
                        )}
                      </p>
                      <p className="text-sm text-muted">{user.email ?? user.id.slice(0, 8)}</p>
                    </td>
                    <td className={tdClass}>
                      <select
                        value={user.role}
                        // Taking admin from yourself is refused by the API, so don't offer it.
                        disabled={isMe}
                        title={isMe ? "O'z rolingizni o'zgartirib bo'lmaydi" : undefined}
                        onChange={(e) => setUserRole(user.id, user.name, user.role, e.target.value)}
                        aria-label={`${user.name ?? "foydalanuvchi"} roli`}
                        className={`${inputClass} h-10 disabled:opacity-60`}
                      >
                        {ROLES.map((r) => (
                          <option key={r.value} value={r.value}>
                            {r.label}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className={tdClass}>
                      {isMe ? (
                        <span className="text-sm text-muted">—</span>
                      ) : user.role === "admin" ? (
                        <button
                          type="button"
                          onClick={() => setUserRole(user.id, user.name, user.role, "student")}
                          className="btn-ghost focusable h-9 px-3 text-sm text-rose-500"
                        >
                          Adminlikdan olish
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setUserRole(user.id, user.name, user.role, "admin")}
                          className="btn-primary focusable h-9 px-3 text-sm"
                        >
                          Admin qilish
                        </button>
                      )}
                    </td>
                    <td className={`${tdClass} text-muted`}>
                      {user.completed_count} / {user.attempts_count}
                    </td>
                    <td className={`${tdClass} font-semibold text-primary`}>{user.best_score ?? "—"}</td>
                    <td className={`${tdClass} text-muted`}>{new Date(user.created_at).toLocaleDateString("uz-UZ")}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <LoadMore hasMore={list.hasMore} loading={list.loadingMore} onClick={list.loadMore} shown={list.items.length} />
        </div>
      )}
    </AdminPage>
  );
}
