import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Icon } from "@/components/ui/Icon";

export function SectionHeader({
  icon,
  title,
  href,
  linkLabel = "Barchasini ko'rish",
}: {
  icon: string;
  title: string;
  href?: string;
  linkLabel?: string;
}) {
  return (
    <div className="mb-6 flex items-center justify-between gap-4">
      <h2 className="flex items-center gap-2.5 text-xl font-bold text-ink">
        <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-card-hover text-primary">
          <Icon name={icon} className="h-4 w-4" />
        </span>
        {title}
      </h2>
      {href && (
        <Link
          href={href}
          className="focusable flex shrink-0 items-center gap-1.5 rounded-lg px-1 text-base font-semibold text-primary hover:text-primary-soft"
        >
          {linkLabel}
          <ArrowRight className="h-4 w-4" />
        </Link>
      )}
    </div>
  );
}
