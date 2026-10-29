"use client";

/** "Ko'proq yuklash" footer for a paged admin table. */
export function LoadMore({
  hasMore,
  loading,
  onClick,
  shown,
}: {
  hasMore: boolean;
  loading: boolean;
  onClick: () => void;
  shown: number;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-5 py-4 text-base text-muted">
      <span>{shown} ta ko&apos;rsatilmoqda</span>
      {hasMore && (
        <button type="button" onClick={onClick} disabled={loading} className="btn-ghost focusable h-11 px-5 text-base">
          {loading ? "Yuklanmoqda…" : "Ko'proq yuklash"}
        </button>
      )}
    </div>
  );
}
