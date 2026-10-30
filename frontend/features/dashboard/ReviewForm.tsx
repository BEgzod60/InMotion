"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, Star } from "lucide-react";
import { ApiError } from "@/lib/studentApi";
import { reviewApi } from "@/lib/reviewApi";

const MIN_LENGTH = 10;
const MAX_LENGTH = 600;

/**
 * "Fikr qoldiring" card. A student has at most one review: this loads it if
 * it exists and saving again edits it. What they write appears on the public
 * landing page under their first name and last initial.
 */
export function ReviewForm() {
  const [rating, setRating] = useState(0);
  const [hover, setHover] = useState(0);
  const [text, setText] = useState("");
  const [examLabel, setExamLabel] = useState("");
  const [saved, setSaved] = useState(false);
  const [hasReview, setHasReview] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    reviewApi
      .mine()
      .then((mine) => {
        if (!mine) return;
        setHasReview(true);
        setRating(mine.rating);
        setText(mine.text);
        setExamLabel(mine.exam_label ?? "");
      })
      .catch(() => {
        /* The form still works without prefill. */
      });
  }, []);

  const valid = rating >= 1 && text.trim().length >= MIN_LENGTH;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!valid || busy) return;
    setBusy(true);
    setError(null);
    try {
      await reviewApi.save({
        rating,
        text: text.trim(),
        exam_label: examLabel.trim() || null,
      });
      setSaved(true);
      setHasReview(true);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Saqlab bo'lmadi. Qayta urinib ko'ring.");
    } finally {
      setBusy(false);
    }
  }

  const shown = hover || rating;

  return (
    <section className="card p-4 sm:p-6">
      <h2 className="text-lg font-bold text-ink">
        {hasReview ? "Sharhingizni tahrirlang" : "Fikringizni qoldiring"}
      </h2>
      <p className="mt-1 text-sm text-muted">
        Sharhingiz bosh sahifada ismingiz va familiyangizning bosh harfi bilan ko&apos;rinadi.
      </p>

      <form onSubmit={submit} className="mt-4 flex flex-col gap-4">
        <div
          className="flex gap-1"
          role="radiogroup"
          aria-label="Baho"
          onMouseLeave={() => setHover(0)}
        >
          {[1, 2, 3, 4, 5].map((value) => (
            <button
              key={value}
              type="button"
              role="radio"
              aria-checked={rating === value}
              aria-label={`${value} yulduz`}
              onMouseEnter={() => setHover(value)}
              onClick={() => {
                setRating(value);
                setSaved(false);
              }}
              className="focusable rounded-lg p-1 transition-transform hover:scale-110"
            >
              <Star
                className={`h-7 w-7 transition-colors ${
                  value <= shown ? "fill-gold text-gold" : "text-line"
                }`}
              />
            </button>
          ))}
        </div>

        <input
          value={examLabel}
          onChange={(e) => {
            setExamLabel(e.target.value);
            setSaved(false);
          }}
          maxLength={64}
          placeholder="Qaysi imtihonga tayyorlandingiz? (masalan: SAT Digital)"
          className="focusable h-11 rounded-xl border border-line bg-card px-3 text-sm text-ink placeholder:text-muted"
        />

        <div>
          <textarea
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              setSaved(false);
            }}
            maxLength={MAX_LENGTH}
            rows={4}
            placeholder="Platforma haqida fikringiz…"
            className="focusable w-full resize-none rounded-xl border border-line bg-card px-3 py-2.5 text-sm text-ink placeholder:text-muted"
          />
          <p className="mt-1 text-right text-xs text-muted">
            {text.trim().length}/{MAX_LENGTH}
          </p>
        </div>

        {error && (
          <p role="alert" className="text-sm text-red-600">
            {error}
          </p>
        )}

        <div className="flex items-center gap-3">
          <button type="submit" disabled={!valid || busy} className="btn-primary focusable h-11 px-6 disabled:opacity-50">
            {busy ? "Saqlanmoqda…" : hasReview ? "Yangilash" : "Yuborish"}
          </button>
          {saved && (
            <span className="flex items-center gap-1.5 text-sm font-medium text-[#0E9F6E]">
              <CheckCircle2 className="h-4 w-4" aria-hidden /> Saqlandi, rahmat!
            </span>
          )}
        </div>
      </form>
    </section>
  );
}
