"use client";

import { cn } from "@/lib/cn";

type FilterPillProps = {
  active: boolean;
  count: number;
  onClick: () => void;
  children: React.ReactNode;
  size?: "sm" | "md";
};

/**
 * A filter pill with an optional count. Active pills fill with ink. Draws at
 * 36px (32 for `sm`) with a 44px hit area.
 */
export function FilterPill({
  active,
  count,
  onClick,
  children,
  size = "md",
}: FilterPillProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        "inline-flex items-center gap-1.5 shrink-0 whitespace-nowrap",
        "relative border rounded-full cursor-pointer font-medium",
        "before:absolute before:inset-x-0 before:-inset-y-1 before:content-['']",
        "transition-[background-color,border-color,color,transform] duration-[160ms] ease-[var(--ease)] active:scale-[0.98]",
        size === "md" ? "h-9 px-3.5 text-[14px]" : "h-8 px-3 text-[13px]",
        active
          ? "bg-[var(--ink)] text-[var(--surface)] border-[var(--ink)]"
          : "bg-[var(--surface)] text-[var(--ink-2)] border-[var(--line)] hover:border-[var(--line-2)] hover:text-[var(--ink)]"
      )}
    >
      <span>{children}</span>
      {count > 0 && (
        <span
          className={cn(
            "type-figure leading-none text-[12px]",
            active ? "text-[var(--surface)] opacity-70" : "text-[var(--muted)]"
          )}
        >
          {count}
        </span>
      )}
    </button>
  );
}
