"use client";

import { useState } from "react";
import { Eye, EyeOff, Star } from "lucide-react";
import { AdminPage } from "@/components/admin/AdminPage";
import { useToast } from "@/components/admin/AdminProviders";
import { LoadMore } from "@/components/admin/LoadMore";
import { EmptyState } from "@/components/ui/EmptyState";
import { Skeleton } from "@/components/ui/Skeleton";
import { errorMessage } from "@/lib/adminApi";
import { adminReviews, PAGE_SIZE } from "@/lib/adminCatalogApi";
import { usePaged } from "@/lib/hooks/usePaged";
import type { AdminReview } from "@/types/catalog";

const FILTERS = [
  { key: "all", label: "Hammasi" },
  { key: "shown", label: "Ko'rinadigan" },
  { key: "hidden", label: "Yashirin" },
] as const;

export default function AdminReviewsPage() {
  const toast = useToast();
  const list = usePaged((offset) => adminReviews.list({ offset }), PAGE_SIZE, []);
  const [filter, setFilter] = useState<(typeof FILTERS)[number]["key"]>("all");

  const visible = list.items.filter(
    (r) => filter === "all" || (filter === "shown" ? r.is_published : !r.is_published),
  );

  async function toggle(review: AdminReview) {
    try {
      await adminReviews.setPublished(review.id, !review.is_published);
      toast.success(review.is_published ? "Sharh bosh sahifadan yashirildi." : "Sharh bosh sahifada ko'rinadi.");
      list.reload();
    } catch (e) {
      toast.error(errorMessage(e));
    }
  }

  return (
    <AdminPage
      icon="Award"
      title="Sharhlar"
      description="Talabalar yozgan fikrlar. Yashirilgan sharh bosh sahifada ko'rinmaydi, lekin o'chib ketmaydi."
      error={list.error}
    >
      <div className="mb-6 flex flex-wrap gap-2" role="group" aria-label="Ko'rinish bo'yicha">
        {FILTERS.map((f) => (
          <button
            key={f.key}
            type="button"
            onClick={() => setFilter(f.key)}
            aria-pressed={filter === f.key}
            className={`focusable rounded-full px-4 py-2 text-base font-semibold transition-colors ${
              filter === f.key ? "bg-primary text-on-primary" : "border border-line bg-card text-ink hover:bg-card-hover"
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {list.loading ? (
        <Skeleton className="h-64 w-full rounded-2xl" />
      ) : visible.length === 0 ? (
        <EmptyState icon="Award" title="Sharh yo'q" description="Talabalar kabinetdagi forma orqali sharh yozadi." />
      ) : (
        <div className="card divide-y divide-line">
          {visible.map((review) => (
            <article key={review.id} className={`flex flex-wrap items-start gap-5 p-6 ${review.is_published ? "" : "opacity-60"}`}>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <p className="text-lg font-bold text-ink">{review.user_name ?? "Noma'lum"}</p>
                  <span className="flex" role="img" aria-label={`${review.rating} / 5`}>
                    {Array.from({ length: 5 }).map((_, i) => (
                      <Star
                        key={i}
                        aria-hidden
                        className={`h-4 w-4 ${i < review.rating ? "fill-gold text-gold" : "text-line"}`}
                      />
                    ))}
                  </span>
                  {review.exam_label && (
                    <span className="rounded-full bg-primary-tint px-3 py-0.5 text-sm font-semibold text-primary">
                      {review.exam_label}
                    </span>
                  )}
                  {!review.is_published && (
                    <span className="rounded-full bg-line px-3 py-0.5 text-sm font-semibold text-muted">Yashirin</span>
                  )}
                </div>
                <p className="mt-0.5 text-sm text-muted">
                  {review.user_email ?? "email yo'q"} · {new Date(review.created_at).toLocaleDateString("uz-UZ")}
                </p>
                <p className="mt-3 text-base leading-relaxed text-ink">{review.text}</p>
              </div>
              <button type="button" onClick={() => toggle(review)} className="btn-ghost focusable h-11 gap-2 px-5 text-base">
                {review.is_published ? (
                  <>
                    <EyeOff className="h-5 w-5" aria-hidden /> Yashirish
                  </>
                ) : (
                  <>
                    <Eye className="h-5 w-5" aria-hidden /> Ko&apos;rsatish
                  </>
                )}
              </button>
            </article>
          ))}
          <LoadMore hasMore={list.hasMore} loading={list.loadingMore} onClick={list.loadMore} shown={list.items.length} />
        </div>
      )}
    </AdminPage>
  );
}
