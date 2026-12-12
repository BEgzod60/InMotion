"use client";

import Image from "next/image";
import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { useLanguage } from "@/components/providers/LanguageProvider";
import { Icon } from "@/components/ui/Icon";

/**
 * Top of a page that is only a list of tests: a back link and one compact
 * card with the subject name, its icon and (when known) its topics.
 */
export function TestsHeader({
  icon,
  title,
  topics,
  backHref,
}: {
  icon: string;
  title: string;
  /** Comma-separated topic list, as stored in the category description. */
  topics?: string | null;
  backHref: string;
}) {
  const { t } = useLanguage();
  const list = (topics ?? "")
    .split(",")
    .map((t) => t.trim())
    .filter(Boolean);

  return (
    <div className="flex flex-col gap-5">
      <Link
        href={backHref}
        className="focusable inline-flex w-fit items-center gap-1 rounded-lg text-sm font-semibold text-ink hover:text-primary"
      >
        <ChevronLeft className="h-4 w-4" aria-hidden />
        {t("tests.back")}
      </Link>

      <section className="relative isolate overflow-hidden rounded-3xl bg-navy">
        <Image
          src="/images/hero-bg.png"
          alt=""
          fill
          priority
          sizes="(max-width: 1024px) 100vw, 1000px"
          className="-z-20 animate-ken-burns object-cover object-center"
        />
        <div
          className="absolute inset-0 -z-10 bg-[radial-gradient(900px_420px_at_85%_0%,rgba(168,85,247,0.45)_0%,rgba(76,29,149,0.86)_50%,rgba(46,16,101,0.96)_100%)]"
          aria-hidden
        />
        <div className="flex items-start justify-between gap-4 p-5 sm:p-8">
          <div className="min-w-0">
            <h1 className="text-2xl font-extrabold tracking-tight text-white sm:text-4xl">{title}</h1>
            {list.length > 0 && (
              <>
                <p className="mt-4 text-base font-bold text-white sm:mt-5">{t("tests.topics")}</p>
                <p className="mt-2 text-sm text-white/80 sm:text-base">{list.join(" | ")}</p>
              </>
            )}
          </div>
          <Icon name={icon} className="h-8 w-8 shrink-0 text-white/80 sm:h-10 sm:w-10" />
        </div>
      </section>
    </div>
  );
}
