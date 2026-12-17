import { cn } from "@/lib/cn";
import { getInitials } from "@/lib/nav/initials";

type Size = "sm" | "md" | "lg";

const SIZES: Record<Size, string> = {
  sm: "size-6 text-[11px]",
  md: "size-7 text-[12px]",
  lg: "size-8 text-[13px]",
};

// A soft tint per person, picked from the name so it stays stable. Uses the
// token washes so it holds in dark mode.
const TINTS = [
  "bg-[var(--accent-wash)] text-[var(--accent-ink)]",
  "bg-[var(--ok-wash)] text-[var(--ok)]",
  "bg-[var(--warn-wash)] text-[var(--warn)]",
  "bg-[var(--surface-2)] text-[var(--ink-2)]",
];

function tintFor(name: string): string {
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return TINTS[h % TINTS.length];
}

interface CrewAvatarProps {
  name: string;
  size?: Size;
  className?: string;
}

export function CrewAvatar({ name, size = "md", className }: CrewAvatarProps) {
  const initials = getInitials(name);
  return (
    <span
      className={cn(
        "inline-flex items-center justify-center rounded-full shrink-0",
        "ring-2 ring-[var(--surface)] font-semibold leading-none",
        tintFor(name.trim()),
        SIZES[size],
        className
      )}
      aria-hidden="true"
    >
      {initials}
    </span>
  );
}
