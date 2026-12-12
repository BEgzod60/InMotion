import Image from "next/image";
import Link from "next/link";

export function Logo({ compact = false }: { compact?: boolean }) {
  return (
    <Link href="/app" className="focusable flex items-center gap-2.5 rounded-xl" aria-label="InMotion">
      <Image
        src="/images/m-logo.png"
        alt=""
        width={36}
        height={36}
        className="h-9 w-9 shrink-0 object-contain"
        priority
      />
      {!compact && (
        <span className="text-xl font-extrabold tracking-tight text-ink">
          <span className="text-primary">In</span>Motion
        </span>
      )}
    </Link>
  );
}
