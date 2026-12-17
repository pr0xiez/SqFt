import { cn } from "@/lib/cn";

/**
 * Progress as a plain meter: an 8px pill track with a blueprint fill (Studio
 * keeps the TapeMeter name and API from the tape-measure days).
 *
 * `marker` drops an ink tick at a second point (a pace or a target).
 */
export function TapeMeter({
  value,
  marker,
  markerLabel,
  label,
  size = "md",
  className,
}: {
  /** Progress, 0 to 1. Clamped. */
  value: number;
  /** Optional second point, 0 to 1 (e.g. where you should be by today). */
  marker?: number;
  /** Text above the marker line. */
  markerLabel?: string;
  /** Accessible name, e.g. "Booked revenue toward goal". */
  label: string;
  size?: "sm" | "md";
  className?: string;
}) {
  const pct = Math.round(Math.min(1, Math.max(0, value)) * 1000) / 10;
  const markerPct =
    marker === undefined
      ? null
      : Math.round(Math.min(1, Math.max(0, marker)) * 1000) / 10;

  return (
    <div
      className={cn(
        "relative rounded-full bg-[var(--surface-2)]",
        size === "md" ? "h-2" : "h-1.5",
        markerLabel ? "mt-6" : null,
        className
      )}
    >
      {/* native meter for assistive tech; the bar below is decoration */}
      <meter
        className="sr-only"
        min={0}
        max={100}
        value={pct}
        aria-label={label}
      >
        {pct}%
      </meter>

      {pct > 0 && (
        <div
          className="tape-blade absolute left-0 top-0 bottom-0 animate-[tape-pull_.9s_var(--ease)_both]"
          style={{ width: `${pct}%` }}
        />
      )}

      {markerPct !== null && (
        <div
          className="absolute -top-1 -bottom-1 w-[2px] -ml-px rounded-full bg-[var(--ink)]"
          style={{ left: `${markerPct}%` }}
        >
          {markerLabel ? (
            <span className="absolute bottom-full mb-1 left-1/2 -translate-x-1/2 whitespace-nowrap text-[12px] font-medium text-[var(--ink-2)]">
              {markerLabel}
            </span>
          ) : null}
        </div>
      )}
    </div>
  );
}
