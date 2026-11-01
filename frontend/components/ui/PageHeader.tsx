import { Icon } from "@/components/ui/Icon";

export function PageHeader({
  icon,
  title,
  description,
  actions,
}: {
  icon: string;
  title: string;
  description?: string;
  actions?: React.ReactNode;
}) {
  return (
    <header className="mb-4 flex flex-wrap items-start justify-between gap-3 sm:mb-6 sm:gap-4">
      <div className="flex min-w-0 items-start gap-3">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl sm:h-11 sm:w-11 sm:rounded-2xl bg-card-hover text-primary">
          <Icon name={icon} className="h-5 w-5" />
        </span>
        <div className="min-w-0">
          <h1 className="text-xl font-bold tracking-tight sm:text-2xl text-ink">{title}</h1>
          {description && <p className="mt-0.5 text-xs text-muted sm:mt-1 sm:text-sm">{description}</p>}
        </div>
      </div>
      {actions}
    </header>
  );
}
