import { PageHeader } from "@/components/ui/PageHeader";

export function AdminPage({
  icon,
  title,
  description,
  actions,
  error,
  children,
}: {
  icon: string;
  title: string;
  description?: string;
  actions?: React.ReactNode;
  error?: string | null;
  children: React.ReactNode;
}) {
  return (
    <div>
      <PageHeader icon={icon} title={title} description={description} actions={actions} />
      {error && (
        <p
          role="alert"
          className="mb-4 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-2.5 text-sm text-rose-300"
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
    <label className="flex flex-col gap-1.5">
      <span className="text-xs font-semibold uppercase tracking-wide text-muted">{label}</span>
      {children}
      {hint && <span className="text-xs text-muted">{hint}</span>}
    </label>
  );
}

export const inputClass =
  "focusable h-10 rounded-xl border border-line bg-bg px-3 text-sm text-ink placeholder:text-muted";
export const textareaClass =
  "focusable min-h-[80px] rounded-xl border border-line bg-bg px-3 py-2 text-sm text-ink placeholder:text-muted";
