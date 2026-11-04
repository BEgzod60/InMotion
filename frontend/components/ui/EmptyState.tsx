import Image from "next/image";

import { Icon } from "@/components/ui/Icon";

export function EmptyState({
  icon = "Sparkles",
  image,
  title,
  description,
  action,
}: {
  icon?: string;
  /** Mascot picture shown instead of the round icon sticker. */
  image?: string;
  title: string;
  description?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="col-span-full flex flex-col items-center gap-2 px-4 py-12 text-center sm:gap-3 sm:py-16">
      {image ? (
        <Image src={image} alt="" width={640} height={640} className="animate-float h-36 w-auto sm:h-48" />
      ) : (
        /* Soft halo instead of a frame: the icon floats on the page. */
        <span className="relative flex h-20 w-20 items-center justify-center rounded-full bg-primary/10 text-primary sm:h-24 sm:w-24">
          <span className="absolute inset-[-10px] rounded-full bg-primary/5" aria-hidden />
          <Icon name={icon} className="relative h-9 w-9 sm:h-11 sm:w-11" />
        </span>
      )}
      <p className="mt-2 text-lg font-bold text-ink sm:text-2xl">{title}</p>
      {description && <p className="max-w-md text-sm leading-relaxed text-muted sm:text-base">{description}</p>}
      {action}
    </div>
  );
}
