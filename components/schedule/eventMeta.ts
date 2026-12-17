import {
  CalendarBlankIcon,
  HouseIcon,
  type Icon,
  RowsIcon,
} from "@/components/ui/icons";

/*
 * Event types are told apart by an icon and a word, never by colour alone.
 * Jobs carry the blueprint wash (they are the work); visits are neutral grey;
 * "other" is an outlined white chip. Green, amber and red are kept for status.
 */

/** The thin type stripe on agenda cards and the job sheet. */
export const EVENT_ACCENT: Record<string, string> = {
  job: "bg-[var(--accent)]",
  visit: "bg-[var(--muted)]",
  other: "bg-[var(--line-2)]",
};

export const EVENT_LABEL: Record<string, string> = {
  job: "Job",
  visit: "Visit",
  other: "Other",
};

export const EVENT_ICON: Record<string, Icon> = {
  job: RowsIcon,
  visit: HouseIcon,
  other: CalendarBlankIcon,
};

/** The type pill (icon + word) on agenda cards and the job sheet. */
const EVENT_TAG: Record<string, string> = {
  job: "bg-[var(--accent-wash)] text-[var(--accent-ink)]",
  visit: "bg-[var(--surface-2)] text-[var(--ink-2)]",
  other:
    "bg-[var(--surface)] text-[var(--ink-2)] shadow-[inset_0_0_0_1px_var(--line-2)]",
};

/** The icon colour inside a grid chip. */
const EVENT_ICON_TONE: Record<string, string> = {
  job: "text-[var(--accent-ink)]",
  visit: "text-[var(--ink-2)]",
  other: "text-[var(--ink-2)]",
};

export function eventAccent(type: string): string {
  return EVENT_ACCENT[type] ?? EVENT_ACCENT.other;
}

export function eventLabel(type: string): string {
  return EVENT_LABEL[type] ?? "Other";
}

export function eventIcon(type: string): Icon {
  return EVENT_ICON[type] ?? EVENT_ICON.other;
}

export function eventTagClass(type: string): string {
  return EVENT_TAG[type] ?? EVENT_TAG.other;
}

export function eventIconTone(type: string): string {
  return EVENT_ICON_TONE[type] ?? EVENT_ICON_TONE.other;
}
