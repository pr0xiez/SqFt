import {
  eventIcon,
  eventLabel,
  eventTagClass,
} from "@/components/schedule/eventMeta";
import { cn } from "@/lib/cn";

/** The event type as a 28px pill: icon + word, so colour is never alone. */
export function EventTypeTag({
  type,
  label,
  className,
}: {
  type: string;
  /** Override the word (some surfaces call "other" an "Event"). */
  label?: string;
  className?: string;
}) {
  const TypeIcon = eventIcon(type);
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 h-7 pl-2.5 pr-3 rounded-full text-[13px] font-medium leading-none whitespace-nowrap align-middle",
        eventTagClass(type),
        className
      )}
    >
      <TypeIcon aria-hidden="true" weight="bold" className="size-[14px]" />
      {label ?? eventLabel(type)}
    </span>
  );
}
