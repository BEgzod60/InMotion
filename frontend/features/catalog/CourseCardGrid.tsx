"use client";

import { useLanguage } from "@/components/providers/LanguageProvider";
import Image from "next/image";
import Link from "next/link";
import { BookOpen, Clock } from "lucide-react";
import { EmptyState } from "@/components/ui/EmptyState";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { Skeleton } from "@/components/ui/Skeleton";
import type { CourseCard } from "@/types/catalog";

const LEVEL_LABEL: Record<string, string> = {
  beginner: "Boshlang'ich",
  intermediate: "O'rta",
  advanced: "Yuqori",
};

export function CourseCardGrid({
  courses,
  loading,
}: {
  courses: CourseCard[];
  loading: boolean;
}) {
  const { t } = useLanguage();
  if (loading) {
    return (
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {Array.from({ length: 3 }).map((_, i) => (
          <Skeleton key={i} className="h-[260px] w-full rounded-2xl" />
        ))}
      </div>
    );
  }

  return (
    <div className="grid gap-3 sm:gap-4 md:grid-cols-2 xl:grid-cols-3">
      {courses.map((course) => (
        <Link
          key={course.id}
          href={`/app/courses/${course.slug}`}
          className="card-interactive focusable group flex flex-col overflow-hidden"
        >
          <div className="relative h-24 w-full sm:h-36 overflow-hidden bg-card-hover">
            {course.cover_image_url ? (
              <Image
                src={course.cover_image_url}
                alt=""
                fill
                sizes="(max-width: 768px) 100vw, 33vw"
                className="object-cover transition-transform duration-300 group-hover:scale-[1.03]"
              />
            ) : (
              <span className="flex h-full items-center justify-center text-primary/50">
                <BookOpen className="h-8 w-8" aria-hidden />
              </span>
            )}
            <span className="absolute left-3 top-3 chip bg-black/50 text-white backdrop-blur">
              {course.category_name ?? "Kurs"}
            </span>
            <span
              className={`absolute right-3 top-3 rounded-full px-3 py-1 text-sm font-semibold ${
                course.price_type === "paid" ? "tint-amber" : "tint-green"
              }`}
            >
              {course.price_type === "paid" ? "Pullik" : "Bepul"}
            </span>
          </div>

          <div className="flex flex-1 flex-col p-3.5 sm:p-5">
            <h3 className="font-semibold text-ink">{course.title}</h3>
            {course.description && (
              <p className="mt-1.5 line-clamp-2 text-sm leading-relaxed text-muted">
                {course.description}
              </p>
            )}

            <dl className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-muted">
              <div className="flex items-center gap-1.5">
                <BookOpen className="h-3.5 w-3.5" aria-hidden />
                <dd>{course.lesson_count} dars</dd>
              </div>
              {course.total_minutes > 0 && (
                <div className="flex items-center gap-1.5">
                  <Clock className="h-3.5 w-3.5" aria-hidden />
                  <dd>{course.total_minutes} daq</dd>
                </div>
              )}
              <dd className="text-primary">{LEVEL_LABEL[course.level] ?? course.level}</dd>
            </dl>

            {course.progress_percent != null && (
              <div className="mt-auto pt-4">
                <div className="mb-1.5 flex justify-between text-xs text-muted">
                  <span>{t("course.progress")}</span>
                  <span className="font-semibold text-primary">{course.progress_percent}%</span>
                </div>
                <ProgressBar value={course.progress_percent} label={t("cont.progress", { name: course.title })} />
              </div>
            )}
          </div>
        </Link>
      ))}

      {courses.length === 0 && (
        <EmptyState
          icon="GraduationCap"
          title={t("course.emptyTitle")}
          description={t("course.emptyHint")}
        />
      )}
    </div>
  );
}
