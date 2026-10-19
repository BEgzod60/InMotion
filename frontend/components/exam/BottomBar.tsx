"use client";

export function BottomBar({
  studentName,
  index,
  total,
  onOpenNavigator,
  onBack,
  onNext,
  nextLabel,
}: {
  studentName: string;
  index: number;
  total: number;
  onOpenNavigator: () => void;
  onBack: () => void;
  onNext: () => void;
  nextLabel: string;
}) {
  return (
    <footer className="z-20 flex h-14 shrink-0 items-center justify-between border-t border-gray-200 bg-white px-3 md:px-4">
      <span className="hidden min-w-0 flex-1 truncate text-sm text-gray-600 lg:block">
        {studentName}
      </span>

      <button
        onClick={onOpenNavigator}
        className="shrink-0 whitespace-nowrap rounded border border-gray-300 px-3 py-1.5 text-sm font-medium hover:bg-gray-50"
      >
        Question {index + 1} of {total} ▴
      </button>

      <div className="flex min-w-0 flex-1 shrink-0 justify-end gap-2">
        <button
          onClick={onBack}
          disabled={index === 0}
          className="rounded border border-gray-300 px-3 py-1.5 text-sm disabled:opacity-40"
        >
          Back
        </button>
        <button
          onClick={onNext}
          className="whitespace-nowrap rounded bg-brand px-4 py-1.5 text-sm font-medium text-white"
        >
          {nextLabel}
        </button>
      </div>
    </footer>
  );
}
