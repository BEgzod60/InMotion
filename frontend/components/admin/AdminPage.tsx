import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { Icon } from "@/components/ui/Icon";

export function AdminPage({
  icon,
  title,
  description,
  actions,
  error,
  crumbs,
  children,
}: {
  icon: string;
  title: string;
  description?: string;
  actions?: React.ReactNode;
  error?: string | null;
  /** Parent pages, shown as a trail above the title. */
  crumbs?: { label: string; href: string }[];
  children: React.ReactNode;
}) {
  return (
    <div className="mx-auto w-full max-w-[1200px]">
      {crumbs && crumbs.length > 0 && (
        <nav aria-label="Yo'l" className="mb-3 flex flex-wrap items-center gap-1.5 text-sm text-muted">
          {crumbs.map((crumb) => (
            <span key={crumb.href} className="flex items-center gap-1.5">
              <Link href={crumb.href} className="focusable rounded-md hover:text-primary">
                {crumb.label}
              </Link>
              <ChevronRight className="h-3.5 w-3.5" aria-hidden />
            </span>
          ))}
          <span className="font-medium text-ink">{title}</span>
        </nav>
      )}

      <header className="mb-8 flex flex-wrap items-start justify-between gap-4">
        <div className="flex min-w-0 items-start gap-4">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-primary-tint text-primary">
            <Icon name={icon} className="h-6 w-6" />
          </span>
          <div className="min-w-0">
            <h1 className="text-3xl font-extrabold tracking-tight text-ink">{title}</h1>
            {description && <p className="mt-1.5 max-w-2xl text-base text-muted">{description}</p>}
          </div>
        </div>
        {actions && <div className="flex flex-wrap items-center gap-3">{actions}</div>}
      </header>

      {error && (
        <p
          role="alert"
          className="mb-6 rounded-2xl border border-rose-500/30 bg-rose-500/10 px-5 py-3.5 text-base text-rose-500"
        >
          {error}
        </p>
      )}
      {children}
    </div>
  );
}

export function Field({
  label,
  children,
  hint,
}: {
  label: string;
  children: React.ReactNode;
  hint?: string;
}) {
  return (
    <label className="flex min-w-0 flex-col gap-2">
      <span className="text-sm font-semibold text-ink">{label}</span>
      {children}
      {hint && <span className="truncate text-sm text-muted">{hint}</span>}
    </label>
  );
}

export const inputClass =
  "focusable h-11 rounded-xl border border-line bg-card px-3.5 text-base text-ink shadow-sm transition-all duration-200 placeholder:text-muted hover:border-primary/50 focus:border-primary focus:shadow-[0_0_0_3px_rgb(var(--primary)/0.18)] disabled:opacity-50";
export const textareaClass =
  "focusable min-h-[104px] rounded-xl border border-line bg-card px-3.5 py-2.5 text-base text-ink shadow-sm transition-all duration-200 placeholder:text-muted hover:border-primary/50 focus:border-primary focus:shadow-[0_0_0_3px_rgb(var(--primary)/0.18)] disabled:opacity-50";

/** Table header / cell classes shared by every admin table. */
export const thClass = "px-5 py-3.5 text-left text-xs font-bold uppercase tracking-wide text-muted";
export const tdClass = "px-5 py-4 text-base";

const STATUS_STYLES: Record<string, { label: string; className: string }> = {
  draft: { label: "Qoralama", className: "bg-card-hover text-muted" },
  review: { label: "Ko'rib chiqilmoqda", className: "tint-amber" },
  published: { label: "Nashr qilingan", className: "tint-green" },
  archived: { label: "Arxivda", className: "bg-line text-muted" },
};

export function StatusBadge({ status }: { status: string }) {
  const style = STATUS_STYLES[status] ?? { label: status, className: "bg-card-hover text-muted" };
  return (
    <span className={`inline-flex whitespace-nowrap rounded-full px-3 py-1 text-sm font-semibold ${style.className}`}>
      {style.label}
    </span>
  );
}

export const STATUS_LABEL: Record<string, string> = Object.fromEntries(
  Object.entries(STATUS_STYLES).map(([key, value]) => [key, value.label]),
);
