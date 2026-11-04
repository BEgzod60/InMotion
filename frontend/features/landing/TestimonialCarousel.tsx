"use client";

import { useLanguage } from "@/components/providers/LanguageProvider";
import { useEffect, useState } from "react";
import Image from "next/image";
import { MessageSquarePlus, Quote, Star } from "lucide-react";
import type { PublicReview } from "@/lib/reviewApi";

// How long each review stays in front before the next one takes over.
const DWELL_MS = 3500;
// How long the front card takes to fly off before the next one takes over.
const EXIT_MS = 520;

// Neon rim colour per card (classes defined in globals.css).
const ACCENTS = ["acc-blue", "acc-green", "acc-pink", "acc-violet", "acc-amber"];

const GRADIENTS = [
  "from-[#0165FE] to-[#6D4AEC]",
  "from-[#0E9F6E] to-[#0165FE]",
  "from-[#E0398B] to-[#F5B731]",
  "from-[#C2820B] to-[#E0398B]",
];

/**
 * Where a card sits in the stack, relative to the one in front.
 *   0      front card
 *   1, 2   the two cards visibly peeking out behind it
 *   3+     parked invisibly behind the stack
 * `leaving` is the front card mid-flight: it slides off to the left, and on
 * the next step it is re-parked at the back, so it is "thrown" behind the
 * stack rather than disappearing.
 */
function cardStyle(position: number, leaving: boolean, returning: boolean): React.CSSProperties {
  if (leaving) {
    return {
      transform: "translateX(-115%) translateY(-6%) rotate(-9deg) scale(0.96)",
      opacity: 0,
      zIndex: 40,
    };
  }
  const depth = Math.min(position, 3);
  return {
    transform: `translateY(${depth * 16}px) scale(${1 - depth * 0.055})`,
    // Cards are fully opaque so nothing behind the front card can show
    // through while it settles. Depth is conveyed by darkening instead, and
    // only the cards parked beyond the visible stack fade out.
    opacity: depth >= 3 ? 0 : 1,
    filter: `brightness(${depth === 0 ? 1 : depth === 1 ? 0.78 : 0.58})`,
    // A card that has just flown off slides back in underneath the stack,
    // never over the new front card.
    zIndex: returning ? 1 : 30 - depth,
  };
}

function initials(name: string): string {
  return name
    .split(" ")
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

function Stars({ rating }: { rating: number }) {
  const { t } = useLanguage();
  return (
    <div className="flex gap-1" role="img" aria-label={t("rev.stars", { n: rating })}>
      {Array.from({ length: 5 }).map((_, i) => (
        <Star
          key={i}
          aria-hidden
          style={{ animationDelay: `${i * 220}ms` }}
          className={`h-5 w-5 ${
            i < rating ? "star-twinkle fill-gold text-gold" : "fill-white/10 text-white/30"
          }`}
        />
      ))}
    </div>
  );
}

function ReviewCard({
  review,
  gradient,
  accent,
  live,
}: {
  review: PublicReview;
  gradient: string;
  accent: string;
  live: boolean;
}) {
  return (
    <figure
      className={`neon-review ${accent} ${live ? "neon-review-live" : ""} flex h-full flex-col rounded-3xl border border-white/20 bg-gradient-to-br from-[#1B4FB8] to-[#112F7E] p-6 shadow-lift sm:p-7`}
    >
      <div className="flex items-start justify-between">
        <Quote className="quote-drift h-8 w-8 text-sky drop-shadow-[0_0_8px_rgba(56,189,248,0.8)]" aria-hidden />
        <Stars rating={review.rating} />
      </div>

      <blockquote className="mt-3 line-clamp-5 flex-1 text-base leading-relaxed text-white">
        “{review.text}”
      </blockquote>

      <figcaption className="mt-4 flex items-center gap-3">
        {review.avatar_url ? (
          <Image
            src={review.avatar_url}
            alt=""
            width={44}
            height={44}
            unoptimized
            referrerPolicy="no-referrer"
            className="h-11 w-11 shrink-0 rounded-full object-cover ring-2 ring-white/40"
          />
        ) : (
          <span
            className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-gradient-to-br text-sm font-bold text-white ring-2 ring-white/40 shadow-[0_0_14px_rgb(var(--accent)/0.7)] ${gradient}`}
            aria-hidden
          >
            {initials(review.name)}
          </span>
        )}
        <span className="min-w-0 flex-1 truncate font-semibold text-white">{review.name}</span>
        {review.exam_label && (
          <span className="shrink-0 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold text-sky">
            {review.exam_label}
          </span>
        )}
      </figcaption>
    </figure>
  );
}

/** Shown while loading, and when no student has written a review yet. */
function PlaceholderCard({ loading, onStart }: { loading: boolean; onStart: () => void }) {
  const { t } = useLanguage();
  return (
    <div className="flex h-[300px] flex-col items-center justify-center rounded-3xl border border-white/25 bg-[rgba(18,56,140,0.55)] p-8 text-center backdrop-blur-xl">
      {loading ? (
        <div className="w-full animate-pulse space-y-3" aria-label={t("load.loading")}>
          <div className="mx-auto h-4 w-1/3 rounded bg-white/20" />
          <div className="h-3 w-full rounded bg-white/15" />
          <div className="h-3 w-5/6 rounded bg-white/15" />
          <div className="h-3 w-2/3 rounded bg-white/15" />
        </div>
      ) : (
        <>
          <MessageSquarePlus className="h-10 w-10 text-sky" aria-hidden />
          <p className="mt-4 text-lg font-semibold text-white">{t("rev.first")}</p>
          <p className="mt-1 max-w-xs text-sm text-white/70">
            {t("rev.empty")}
          </p>
          <button
            type="button"
            onClick={onStart}
            className="btn-primary focusable mt-5 h-10 px-5 text-sm"
          >
            {t("tests.start")}
          </button>
        </>
      )}
    </div>
  );
}

export function TestimonialCarousel({
  reviews,
  loading,
  onStart,
}: {
  reviews: PublicReview[];
  loading: boolean;
  onStart: () => void;
}) {
  const { t } = useLanguage();
  const count = reviews.length;
  const [index, setIndex] = useState(0);
  const [leaving, setLeaving] = useState(false);
  // Index of the card that just flew off; it re-enters at the back of the stack.
  const [returned, setReturned] = useState<number | null>(null);
  const [paused, setPaused] = useState(false);

  // A list that shrank (a review was hidden) must not leave the index dangling.
  useEffect(() => {
    if (index >= count) setIndex(0);
  }, [count, index]);

  // Dwell, then fly the front card out, then promote the next one. Pausing
  // simply skips scheduling; hovering mid-flight lets the flight finish.
  useEffect(() => {
    if (paused || count < 2 || leaving) return;
    const dwell = setTimeout(() => setLeaving(true), DWELL_MS);
    return () => clearTimeout(dwell);
  }, [paused, count, leaving, index]);

  useEffect(() => {
    if (!leaving) return;
    const exit = setTimeout(() => {
      setReturned(index);
      setIndex((i) => (i + 1) % count);
      setLeaving(false);
    }, EXIT_MS);
    return () => clearTimeout(exit);
  }, [leaving, count, index]);

  // The returning card only needs its low z-index while it travels back.
  useEffect(() => {
    if (returned === null) return;
    const done = setTimeout(() => setReturned(null), 700);
    return () => clearTimeout(done);
  }, [returned]);

  if (count === 0) {
    return (
      <div className="mx-auto w-full max-w-[520px] animate-fade-in">
        <PlaceholderCard loading={loading} onStart={onStart} />
      </div>
    );
  }

  const jumpTo = (target: number) => {
    setLeaving(false);
    setIndex(target);
  };

  return (
    <div
      className="relative mx-auto w-full max-w-[520px] animate-fade-in"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
    >
      {/* Fixed height: the cards are absolutely stacked, so the container
          cannot size itself. The extra bottom padding is the room the two
          peeking cards use. */}
      <div className="relative h-[340px] pb-9" aria-roledescription="carousel" aria-live="off">
        {reviews.map((review, i) => {
          const position = (i - index + count) % count;
          const isLeaving = leaving && position === 0;
          // Cards further back than the two peeking ones sit still and
          // invisible, so they cost nothing and cannot flash during a swap.
          return (
            <div
              key={review.id}
              aria-hidden={position !== 0}
              className="absolute inset-x-0 top-0 h-[300px] transition-all duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] will-change-transform"
              style={cardStyle(position, isLeaving, returned === i)}
            >
              <ReviewCard
                review={review}
                gradient={GRADIENTS[i % GRADIENTS.length]}
                accent={ACCENTS[i % ACCENTS.length]}
                live={position === 0}
              />
            </div>
          );
        })}
      </div>

      {count > 1 && (
        <div className="relative mt-3 flex items-center justify-center gap-2">
          {reviews.map((review, i) => {
            const active = i === index;
            return (
              <button
                key={review.id}
                type="button"
                onClick={() => jumpTo(i)}
                aria-label={t("rev.showN", { n: i + 1 })}
                aria-current={active}
                className="focusable relative h-1.5 overflow-hidden rounded-full bg-white/25 transition-all duration-300"
                style={{ width: active ? 36 : 12 }}
              >
                {active && (
                  // Remounting on pause/resume restarts the fill in step with
                  // the freshly scheduled timeout; while paused it stays full.
                  <span
                    key={paused ? "paused" : `running-${index}`}
                    className={`absolute inset-0 origin-left rounded-full bg-white ${
                      paused ? "" : "animate-progress-fill"
                    }`}
                    // Same value as the dwell timer, so the bar fills exactly
                    // as the card changes.
                    style={{ animationDuration: `${DWELL_MS}ms` }}
                  />
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
