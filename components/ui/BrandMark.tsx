import { cn } from "@/lib/cn";

/**
 * The SqFt lockup, identical to the marketing site's: the room-corner mark in
 * blueprint and the lowercase wordmark in Geist.
 */
export function BrandMark({
  size = "md",
  className,
}: {
  size?: "sm" | "md" | "lg";
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center select-none leading-none text-[var(--ink)]",
        size === "lg" ? "gap-2.5" : "gap-2",
        className
      )}
    >
      <svg
        aria-hidden="true"
        viewBox="0 0 20 20"
        className={cn(
          "shrink-0 text-[var(--accent)]",
          size === "lg" ? "size-6" : size === "md" ? "size-5" : "size-4"
        )}
      >
        <rect
          x="1"
          y="1"
          width="18"
          height="18"
          rx="4"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
        />
        <path d="M1 8V5a4 4 0 0 1 4-4h3v7z" fill="currentColor" />
      </svg>
      <span
        className={cn(
          "font-semibold tracking-[-0.04em]",
          size === "lg"
            ? "text-[26px]"
            : size === "md"
              ? "text-[21px]"
              : "text-[18px]"
        )}
      >
        sqft
      </span>
    </span>
  );
}
