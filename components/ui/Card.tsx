import type { HTMLAttributes, ReactNode } from "react";
import { cn } from "@/lib/cn";

interface CardProps extends Omit<HTMLAttributes<HTMLElement>, "title"> {
  title?: ReactNode;
  sub?: ReactNode;
  /** Right side of the header row: a link, a button, a count. */
  action?: ReactNode;
  /** Drop the body padding (tables and lists that run edge to edge). */
  flush?: boolean;
}

/**
 * White panel on the warm page ground: 16px corners, a soft shadow in light
 * and a 1px line in dark (the `.card` class). Never a card in a card.
 */
export function Card({
  className,
  title,
  sub,
  action,
  flush = false,
  children,
  ...props
}: CardProps) {
  const hasHeader = Boolean(title || sub || action);
  return (
    <section
      className={cn("card", !flush && "p-4 md:p-5", className)}
      {...props}
    >
      {hasHeader && (
        <div
          className={cn(
            "flex items-start justify-between gap-3",
            flush ? "px-4 md:px-5 pt-4 md:pt-5 pb-3" : "mb-4"
          )}
        >
          <div className="min-w-0">
            {title && <h2 className="type-heading">{title}</h2>}
            {sub && (
              <p className="mt-0.5 text-[13px] leading-[18px] text-[var(--muted)]">
                {sub}
              </p>
            )}
          </div>
          {action ? <div className="shrink-0">{action}</div> : null}
        </div>
      )}
      {children}
    </section>
  );
}
