import { type ButtonHTMLAttributes, forwardRef } from "react";
import { cn } from "@/lib/cn";

/**
 * Studio buttons are pills.
 * - `primary`: blueprint. The one main action on a screen.
 * - `default`: soft grey fill. Most actions.
 * - `ink`: solid ink. A strong secondary, and the "+ New" launcher.
 * - `ghost`: text only. Tertiary actions, toolbar icons.
 * - `danger`: red text, red wash on hover. Destructive actions.
 */
export type ButtonVariant = "default" | "primary" | "ink" | "ghost" | "danger";
type ButtonSize = "sm" | "md" | "lg" | "icon" | "icon-sm";

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
}

const variantStyles: Record<ButtonVariant, string> = {
  default:
    "bg-[var(--surface-2)] text-[var(--ink)] hover:bg-[color-mix(in_oklab,var(--surface-2)_100%,var(--ink)_6%)]",
  primary:
    "bg-[var(--accent)] text-[var(--on-accent)] hover:bg-[var(--accent-hover)]",
  ink: "bg-[var(--ink)] text-[var(--surface)] hover:bg-[var(--ink-2)]",
  ghost:
    "bg-transparent text-[var(--ink-2)] hover:text-[var(--ink)] hover:bg-[var(--hover)]",
  danger: "bg-transparent text-[var(--bad)] hover:bg-[var(--bad-wash)]",
};

// `sm` and `icon-sm` draw at 36px on desktop but stay 44px (the tap floor)
// on phones.
const sizeStyles: Record<ButtonSize, string> = {
  sm: "h-11 md:h-9 px-4 text-[14px] gap-1.5 [&_svg]:size-4",
  md: "h-11 px-5 text-[15px] gap-2 [&_svg]:size-[18px]",
  lg: "h-[52px] px-6 text-[16px] gap-2.5 [&_svg]:size-5",
  /** Round icon-only buttons; give them an aria-label. */
  icon: "size-11 p-0 [&_svg]:size-5",
  "icon-sm": "size-11 md:size-9 p-0 [&_svg]:size-[18px]",
};

/**
 * The button's class string, exposed so non-button elements that should look
 * like a button (e.g. an `<a>`) can share the exact same styles without drift.
 */
export function buttonClasses({
  variant = "default",
  size = "md",
  className,
}: {
  variant?: ButtonVariant;
  size?: ButtonSize;
  className?: string;
} = {}): string {
  return cn(
    "inline-flex items-center justify-center shrink-0 whitespace-nowrap",
    "rounded-full border-0 cursor-pointer select-none no-underline",
    "font-semibold tracking-[-0.005em] leading-none",
    "transition-[background-color,color,transform] duration-[160ms] ease-[var(--ease)]",
    "active:scale-[0.98]",
    "disabled:opacity-50 disabled:cursor-not-allowed disabled:active:scale-100",
    variantStyles[variant],
    sizeStyles[size],
    className
  );
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = "default", size = "md", ...props }, ref) => {
    return (
      <button
        ref={ref}
        className={buttonClasses({ variant, size, className })}
        {...props}
      />
    );
  }
);
Button.displayName = "Button";
