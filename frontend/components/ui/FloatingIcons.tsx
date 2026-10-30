import { Award, BookOpen, GraduationCap, Rocket, Star, Target } from "lucide-react";

// Position, size and timing differ per icon so they never move in sync.
const ICONS = [
  { Icon: GraduationCap, className: "left-[6%] top-[14%] h-9 w-9", delay: "0s", duration: "7s" },
  { Icon: Star, className: "left-[22%] bottom-[12%] h-6 w-6", delay: "-2s", duration: "9s" },
  { Icon: Target, className: "right-[8%] top-[12%] h-9 w-9", delay: "-4s", duration: "8s" },
  { Icon: BookOpen, className: "right-[20%] bottom-[14%] h-7 w-7", delay: "-1s", duration: "10s" },
  { Icon: Rocket, className: "left-[44%] top-[6%] h-6 w-6", delay: "-5s", duration: "11s" },
  { Icon: Award, className: "right-[40%] bottom-[8%] h-6 w-6", delay: "-3s", duration: "9.5s" },
];

/**
 * Decorative icons drifting behind a call-to-action. They are `aria-hidden`,
 * ignore the pointer, and `motion-reduce` stops the animation for visitors
 * who asked for less motion.
 */
export function FloatingIcons() {
  return (
    <div className="pointer-events-none absolute inset-0 -z-10 hidden sm:block" aria-hidden>
      {ICONS.map(({ Icon, className, delay, duration }, index) => (
        <span
          key={index}
          className={`absolute animate-drift text-white/25 motion-reduce:animate-none ${className}`}
          style={{ animationDelay: delay, animationDuration: duration }}
        >
          <Icon className="h-full w-full" strokeWidth={1.5} />
        </span>
      ))}
    </div>
  );
}
