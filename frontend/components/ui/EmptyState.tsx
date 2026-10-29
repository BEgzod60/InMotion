import { Icon } from "@/components/ui/Icon";

export function EmptyState({
  icon = "Sparkles",
  title,
  description,
  action,
}: {
  icon?: string;
  title: string;
  description?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="col-span-full flex flex-col items-center gap-3 rounded-2xl border border-dashed border-line bg-card/40 px-6 py-12 text-center">
      <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-card-hover text-primary">
        <Icon name={icon} className="h-5 w-5" />
      </span>
      <p className="text-lg font-semibold text-ink">{title}</p>
      {description && <p className="max-w-md text-base text-muted">{description}</p>}
      {action}
    </div>
  );
}
