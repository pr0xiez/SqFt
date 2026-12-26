"use client";

import Link from "next/link";
import { useEffect } from "react";
import { EventTypeTag } from "@/components/schedule/EventTypeTag";
import { buttonClasses } from "@/components/ui/Button";
import { CrewAvatar } from "@/components/ui/CrewAvatar";
import { NavigationArrowIcon, PhoneIcon, XIcon } from "@/components/ui/icons";
import { cn } from "@/lib/cn";
import type { CalEvent } from "@/lib/hooks/useEvents";
import {
  formatClock,
  formatSectionLabel,
  mapsHref,
} from "@/lib/schedule/agenda";

const ROW_BASE = "py-3 min-h-[60px] border-t border-[var(--line)]";
const ROW = cn("flex items-center gap-3", ROW_BASE);
const ACTION_ROW = cn(
  ROW,
  "-mx-2 px-2 rounded-[var(--r-in)] no-underline text-[var(--ink)] hover:bg-[var(--hover)] transition-colors duration-[160ms]"
);
/** The blueprint link word at the end of an action row (Directions, Call). */
const ROW_ACTION =
  "inline-flex items-center gap-1.5 min-h-11 text-[15px] font-medium text-[var(--accent-ink)] shrink-0 [&_svg]:size-[18px]";
const ROW_VALUE = "text-[16px] leading-[22px] mt-0.5 [overflow-wrap:anywhere]";

export function JobCard({
  event,
  onClose,
}: {
  event: CalEvent | null;
  onClose: () => void;
}) {
  useEffect(() => {
    if (!event) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [event, onClose]);

  if (!event) return null;

  const workOrder = event.canOpenWorkOrder ? `/my-schedule/${event.id}` : null;
  const secondary = workOrder
    ? `${workOrder}#rooms`
    : event.customerId
      ? `/customers/${event.customerId}`
      : null;
  const primary =
    workOrder ?? (event.estimateId ? `/estimates/${event.estimateId}` : null);

  return (
    <div className="fixed inset-0 z-[500] flex items-end sm:items-center justify-center">
      <div
        className="absolute inset-0 bg-[var(--scrim)]"
        onClick={onClose}
        aria-hidden="true"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={event.title}
        className={cn(
          "relative w-full sm:max-w-[480px] bg-[var(--paper)] sm:border sm:border-[var(--card-border)]",
          "rounded-t-[var(--r-sheet)] sm:rounded-[var(--r-card)] shadow-[var(--shadow)]",
          "px-5 pt-3 sm:pt-5 pb-[calc(24px+env(safe-area-inset-bottom,0px))]",
          "max-h-[90vh] overflow-auto"
        )}
      >
        <div
          aria-hidden="true"
          className="sm:hidden w-9 h-1 mx-auto mb-3 rounded-full bg-[var(--line-2)]"
        />
        <div className="flex items-center justify-between gap-3">
          <EventTypeTag type={event.type} />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className={buttonClasses({ size: "icon" })}
          >
            <XIcon aria-hidden="true" />
          </button>
        </div>
        <h2 className="text-[22px] leading-7 font-semibold tracking-[-0.02em] mt-2 break-words">
          {event.title}
        </h2>
        <div className="text-[14px] leading-5 text-[var(--muted)] mt-1">
          {formatSectionLabel(event.date.slice(0, 10))} ·{" "}
          <span className="type-figure">
            {formatClock(event.startTime)} - {formatClock(event.endTime)}
          </span>
        </div>

        <div className="mt-3">
          {event.customer ? (
            <div className={ROW}>
              <div className="flex-1 min-w-0">
                <div className="type-label">Customer</div>
                <div className={cn(ROW_VALUE, "truncate")}>
                  {event.customer.name}
                </div>
              </div>
            </div>
          ) : null}

          {event.address ? (
            <a
              href={mapsHref(event.address)}
              target="_blank"
              rel="noopener noreferrer"
              className={ACTION_ROW}
            >
              <div className="flex-1 min-w-0">
                <div className="type-label">Address</div>
                <div className={ROW_VALUE}>{event.address}</div>
              </div>
              <span className={ROW_ACTION}>
                <NavigationArrowIcon aria-hidden="true" />
                Directions
              </span>
            </a>
          ) : null}

          {event.customer?.phone ? (
            <a href={`tel:${event.customer.phone}`} className={ACTION_ROW}>
              <div className="flex-1 min-w-0">
                <div className="type-label">Contact</div>
                <div className={cn(ROW_VALUE, "type-figure")}>
                  {event.customer.phone}
                </div>
              </div>
              <span className={ROW_ACTION}>
                <PhoneIcon aria-hidden="true" />
                Call
              </span>
            </a>
          ) : null}

          {event.assignees.length > 0 ? (
            <div className={ROW_BASE}>
              <div className="type-label">Crew</div>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 mt-1.5">
                {event.assignees.map((a) => (
                  <span
                    key={a.id}
                    className="flex items-center gap-2 text-[16px] leading-[22px]"
                  >
                    <CrewAvatar name={a.name} size="sm" /> {a.name}
                  </span>
                ))}
              </div>
            </div>
          ) : null}

          {event.notes ? (
            <div className={ROW_BASE}>
              <div className="type-label">Notes</div>
              <div className={cn(ROW_VALUE, "whitespace-pre-wrap")}>
                {event.notes}
              </div>
            </div>
          ) : null}
        </div>

        {secondary || primary ? (
          <div className="flex flex-col sm:flex-row gap-3 mt-5">
            {secondary ? (
              <Link
                href={secondary}
                className={buttonClasses({
                  size: "lg",
                  className: "w-full sm:w-auto sm:flex-1",
                })}
              >
                {workOrder ? "View rooms" : "View customer"}
              </Link>
            ) : null}
            {primary ? (
              <Link
                href={primary}
                className={buttonClasses({
                  variant: "primary",
                  size: "lg",
                  className: "w-full sm:w-auto sm:flex-1",
                })}
              >
                {workOrder ? "Open work order" : "View estimate"}
              </Link>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  );
}
