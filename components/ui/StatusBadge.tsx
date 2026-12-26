import {
  CheckCircleIcon,
  CircleHalfIcon,
  EyeIcon,
  type Icon,
  PaperPlaneTiltIcon,
  PencilSimpleLineIcon,
  ProhibitIcon,
  WarningCircleIcon,
  XCircleIcon,
} from "@/components/ui/icons";
import { cn } from "@/lib/cn";

/**
 * Status tones. Colour is never the only signal: every status also carries
 * its own icon and label.
 * - `neutral`: drafts, void, plain tags.
 * - `info`: out with the customer (sent, viewed). Blueprint.
 * - `pending`: needs attention but isn't wrong (partial). Amber.
 * - `ok` / `bad`: done, or gone wrong.
 */
export type StatusTone = "neutral" | "info" | "pending" | "ok" | "bad";

export const TONE_CLASSES: Record<StatusTone, string> = {
  neutral: "text-[var(--ink-2)] bg-[var(--surface-2)]",
  info: "text-[var(--accent-ink)] bg-[var(--accent-wash)]",
  pending: "text-[var(--warn)] bg-[var(--warn-wash)]",
  ok: "text-[var(--ok)] bg-[var(--ok-wash)]",
  bad: "text-[var(--bad)] bg-[var(--bad-wash)]",
};

/** Text colour only, for inline status words (e.g. in a meta line). */
export const TONE_TEXT: Record<StatusTone, string> = {
  neutral: "text-[var(--muted)]",
  info: "text-[var(--accent-ink)]",
  pending: "text-[var(--warn)]",
  ok: "text-[var(--ok)]",
  bad: "text-[var(--bad)]",
};

type StatusMeta = { tone: StatusTone; label: string; icon: Icon };

/** Estimate + invoice statuses share one vocabulary of tones. */
const STATUS_META: Record<string, StatusMeta> = {
  draft: { tone: "neutral", label: "Draft", icon: PencilSimpleLineIcon },
  sent: { tone: "info", label: "Sent", icon: PaperPlaneTiltIcon },
  viewed: { tone: "info", label: "Viewed", icon: EyeIcon },
  approved: { tone: "ok", label: "Approved", icon: CheckCircleIcon },
  superseded: { tone: "neutral", label: "Superseded", icon: ProhibitIcon },
  declined: { tone: "bad", label: "Declined", icon: XCircleIcon },
  partial: { tone: "pending", label: "Partial", icon: CircleHalfIcon },
  paid: { tone: "ok", label: "Paid", icon: CheckCircleIcon },
  void: { tone: "neutral", label: "Void", icon: ProhibitIcon },
  overdue: { tone: "bad", label: "Overdue", icon: WarningCircleIcon },
};

export function statusMeta(status: string): StatusMeta {
  return (
    STATUS_META[status] ?? {
      tone: "neutral",
      label: status.charAt(0).toUpperCase() + status.slice(1),
      icon: PencilSimpleLineIcon,
    }
  );
}

export function statusTone(status: string): StatusTone {
  return statusMeta(status).tone;
}

const BADGE_BASE =
  "inline-flex items-center gap-1.5 h-7 px-2.5 rounded-full text-[13px] font-medium leading-none whitespace-nowrap align-middle";

/** A status pill for an estimate or invoice status. */
export function StatusBadge({
  status,
  label,
  className,
}: {
  status: string;
  /** Override the default label (e.g. "Awaiting reply"). */
  label?: string;
  className?: string;
}) {
  const meta = statusMeta(status);
  const StatusIcon = meta.icon;
  return (
    <span className={cn(BADGE_BASE, TONE_CLASSES[meta.tone], className)}>
      <StatusIcon aria-hidden="true" weight="bold" className="size-[14px]" />
      {status === "void" ? (
        <span className="line-through">{label ?? meta.label}</span>
      ) : (
        (label ?? meta.label)
      )}
    </span>
  );
}

/** A tone pill with free text, for non-status tags (sources, roles, flags). */
export function Tag({
  tone = "neutral",
  icon: TagIcon,
  className,
  children,
  title,
}: {
  tone?: StatusTone;
  icon?: Icon;
  className?: string;
  children: React.ReactNode;
  title?: string;
}) {
  return (
    <span
      title={title}
      className={cn(BADGE_BASE, TONE_CLASSES[tone], className)}
    >
      {TagIcon ? (
        <TagIcon aria-hidden="true" weight="bold" className="size-[14px]" />
      ) : null}
      {children}
    </span>
  );
}
