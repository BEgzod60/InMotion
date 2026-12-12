"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  ArrowRight, BarChart3, CalendarClock, CheckCircle2, ClipboardList, FolderKanban, GraduationCap, Megaphone, ShieldCheck, Users, X,
} from "lucide-react";
import { useLanguage } from "@/components/providers/LanguageProvider";
import { Reveal } from "@/components/ui/Reveal";
import { useAsync } from "@/lib/hooks/useAsync";
import { eduApi } from "@/lib/educationApi";
import type { MessageKey } from "@/lib/i18n/messages";

const FEATURES: { icon: typeof Users; title: MessageKey; text: MessageKey }[] = [
  { icon: FolderKanban, title: "edu.pr.f1", text: "edu.pr.f1t" },
  { icon: ClipboardList, title: "edu.pr.f2", text: "edu.pr.f2t" },
  { icon: CalendarClock, title: "edu.pr.f3", text: "edu.pr.f3t" },
  { icon: BarChart3, title: "edu.pr.f4", text: "edu.pr.f4t" },
  { icon: Users, title: "edu.pr.f5", text: "edu.pr.f5t" },
  { icon: Megaphone, title: "edu.pr.f6", text: "edu.pr.f6t" },
];

const STEPS: readonly (readonly [MessageKey, MessageKey])[] = [
  ["edu.pr.s1", "edu.pr.s1t"],
  ["edu.pr.s2", "edu.pr.s2t"],
  ["edu.pr.s3", "edu.pr.s3t"],
  ["edu.pr.s4", "edu.pr.s4t"],
];

const ROLES: readonly (readonly [MessageKey, MessageKey])[] = [
  ["edu.pr.r1", "edu.pr.r1t"],
  ["edu.pr.r2", "edu.pr.r2t"],
  ["edu.pr.r3", "edu.pr.r3t"],
];

function DetailsDialog({ centers, onClose }: { centers: { id: string; name: string; my_role: string }[]; onClose: () => void }) {
  const { t } = useLanguage();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [onClose]);

  return (
    <div className="edu-fade fixed inset-0 z-[70] flex items-end justify-center bg-navy/60 backdrop-blur-[3px] sm:items-center sm:p-4" onMouseDown={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t("edu.pr.about")}
        onMouseDown={(e) => e.stopPropagation()}
        className="edu-pop flex max-h-[94vh] w-full flex-col overflow-hidden rounded-t-[28px] border border-line bg-card shadow-lift sm:max-w-3xl sm:rounded-[28px]"
      >
        <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="relative overflow-hidden bg-gradient-to-br from-[#3B0764] via-[#9333EA] to-[#EC4899] px-6 pb-6 pt-7 text-white sm:px-9">
          <div aria-hidden className="absolute -right-12 -top-20 h-60 w-60 animate-float rounded-full bg-[#D8B4FE]/35 blur-3xl" />
          <button type="button" aria-label={t("edu.close")} onClick={onClose} className="focusable absolute right-3 top-3 z-20 rounded-full bg-white/15 p-1.5 backdrop-blur hover:bg-white/25">
            <X className="h-5 w-5" />
          </button>
          <div className="relative z-10 max-w-md pr-16 sm:pr-0">
            <span className="inline-block rounded-full bg-white/15 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.18em] backdrop-blur">InMotion Education</span>
            <h2 className="mt-3 text-2xl font-extrabold leading-tight tracking-tight sm:text-3xl">{t("edu.pr.heroTitle")}</h2>
            <p className="mt-2 text-sm text-white/80">{t("edu.pr.heroText")}</p>
          </div>
          <Image src="/images/salom-mascot.png" alt="" aria-hidden width={560} height={520} className="animate-float absolute bottom-0 right-4 hidden h-auto w-[170px] drop-shadow-xl sm:block" />
        </div>

        <div className="px-6 py-6 sm:px-9">
          <h3 className="text-sm font-bold uppercase tracking-[0.14em] text-muted">{t("edu.pr.whatsInside")}</h3>
          <ul className="mt-3 grid gap-3 sm:grid-cols-2">
            {FEATURES.map(({ icon: Icon, title, text }, i) => (
              <li key={title} style={{ "--i": i } as React.CSSProperties} className="edu-rise flex gap-3 rounded-2xl border border-line bg-surface p-4">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary-tint text-primary"><Icon className="h-5 w-5" aria-hidden /></span>
                <span>
                  <span className="block font-bold text-ink">{t(title)}</span>
                  <span className="mt-0.5 block text-sm leading-snug text-muted">{t(text)}</span>
                </span>
              </li>
            ))}
          </ul>

          <h3 className="mt-8 text-sm font-bold uppercase tracking-[0.14em] text-muted">{t("edu.pr.how")}</h3>
          <ol className="mt-3 grid gap-3 sm:grid-cols-2">
            {STEPS.map(([title, text], i) => (
              <li key={title} className="flex gap-3">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary text-sm font-extrabold text-on-primary">{i + 1}</span>
                <span>
                  <span className="block font-semibold text-ink">{t(title)}</span>
                  <span className="block text-sm text-muted">{t(text)}</span>
                </span>
              </li>
            ))}
          </ol>

          <h3 className="mt-8 text-sm font-bold uppercase tracking-[0.14em] text-muted">{t("edu.pr.roles")}</h3>
          <ul className="mt-3 flex flex-wrap gap-2">
            {ROLES.map(([role, text]) => (
              <li key={role} className="rounded-xl border border-line bg-card px-3.5 py-2 text-sm">
                <b className="text-ink">{t(role)}</b> <span className="text-muted">· {t(text)}</span>
              </li>
            ))}
          </ul>

          <p className="mt-6 flex items-start gap-2 rounded-xl bg-card-hover p-3.5 text-sm text-muted">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-green-600" aria-hidden />
            {t("edu.pr.isolation")}
          </p>

          {centers.length > 0 && (
            <div className="mt-6">
              <h3 className="text-sm font-bold uppercase tracking-[0.14em] text-muted">{t("edu.pr.yourCenters")}</h3>
              <ul className="mt-3 flex flex-wrap gap-2">
                {centers.map((c) => (
                  <li key={c.id}>
                    <Link
                      href={c.my_role === "student" ? `/education/${c.id}` : `/education/manage/${c.id}`}
                      className="focusable inline-flex items-center gap-1.5 rounded-full border border-primary/30 bg-primary-tint px-3.5 py-1.5 text-sm font-semibold text-primary hover:bg-primary hover:text-on-primary"
                    >
                      <CheckCircle2 className="h-4 w-4" aria-hidden /> {c.name}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
        </div>

        <div className="flex shrink-0 flex-wrap items-center justify-end gap-3 border-t border-line bg-card px-6 py-4 sm:px-9">
          <button type="button" className="btn-ghost focusable" onClick={onClose}>{t("edu.close")}</button>
          <Link href="/education" className="btn-primary focusable h-11 px-6">
            {t("edu.pr.goto")} <ArrowRight className="h-4 w-4" aria-hidden />
          </Link>
        </div>
      </div>
    </div>
  );
}

/**
 * Dashboard advert for InMotion Education: one slim row. "Batafsil" opens the
 * full description (features, steps, roles) with the button that goes to the
 * Education area.
 */
export function EducationPromo() {
  const { t } = useLanguage();
  const centers = useAsync(() => eduApi.centers(), []);
  const [open, setOpen] = useState(false);
  const mine = centers.data ?? [];

  return (
    <>
    <Reveal className="block">
      <section
        aria-label="InMotion Education"
        className="relative isolate flex flex-wrap items-center gap-x-5 gap-y-3 overflow-hidden rounded-2xl border border-white/10 bg-gradient-to-r from-[#3B0764] via-[#9333EA] to-[#EC4899] px-4 py-3.5 pr-24 text-white shadow-[0_18px_40px_-26px_rgb(43_63_208/0.9)] sm:px-6 sm:pr-32"
      >
        <div aria-hidden className="absolute -right-10 -top-16 -z-10 h-40 w-40 rounded-full bg-[#D8B4FE]/35 blur-3xl" />
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white/15 backdrop-blur"><GraduationCap className="h-6 w-6" aria-hidden /></span>
        <div className="min-w-0 flex-1 basis-56">
          <p className="flex items-center gap-2 text-[15px] font-extrabold leading-tight sm:text-base">
            InMotion Education
            <span className="rounded-full bg-[#FF4D6D] px-1.5 py-[1px] text-[9px] font-extrabold uppercase tracking-wide">{t("edu.pr.new")}</span>
          </p>
          <p className="mt-0.5 text-xs text-white/80 sm:text-sm">{t("edu.pr.tagline")}</p>
        </div>
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="focusable group inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-white px-4 py-2 text-sm font-extrabold text-[#3B0764] shadow transition-all hover:-translate-y-0.5 hover:shadow-lg"
        >
          {t("edu.pr.details")} <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" aria-hidden />
        </button>
        <Image src="/images/salom-mascot.png" alt="" aria-hidden width={560} height={520} className="animate-float pointer-events-none absolute bottom-0 right-2 h-auto w-[78px] drop-shadow-lg sm:right-5 sm:w-[96px]" />
      </section>
    </Reveal>
    {/* Outside <Reveal>: its transform would turn `fixed` into "fixed to the card". */}
    {open && <DetailsDialog centers={mine} onClose={() => setOpen(false)} />}
    </>
  );
}
