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
    <div className="col-span-full flex flex-col items-center gap-2 rounded-2xl border border-dashed border-line bg-card/40 px-4 py-8 sm:gap-3 sm:px-6 sm:py-12 text-center">
      <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-card-hover text-primary">
        <Icon name={icon} className="h-5 w-5" />
      </span>
      <p className="text-base font-semibold text-ink sm:text-lg">{title}</p>
      {description && <p className="max-w-md text-sm text-muted sm:text-base">{description}</p>}
      {action}
    </div>
  );
}
