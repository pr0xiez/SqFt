"use client";

import { EventTypeTag } from "@/components/schedule/EventTypeTag";
import { eventAccent } from "@/components/schedule/eventMeta";
import { CrewAvatar } from "@/components/ui/CrewAvatar";
import { MapPinIcon } from "@/components/ui/icons";
import { cn } from "@/lib/cn";
import type { CalEvent } from "@/lib/hooks/useEvents";
import { formatClock } from "@/lib/schedule/agenda";

export function EventCard({
  event,
  onOpen,
}: {
  event: CalEvent;
  onOpen: (event: CalEvent) => void;
}) {
  return (
    <button
      type="button"
      onClick={() => onOpen(event)}
      className={cn(
        "card w-full min-w-0 flex items-stretch gap-3 text-left p-4 cursor-pointer",
        "transition-transform duration-[160ms] ease-[var(--ease)]",
        "active:scale-[0.98]"
      )}
    >
      <div className="w-[52px] shrink-0">
        <div className="type-figure text-[14.5px] leading-5 font-semibold whitespace-nowrap">
          {formatClock(event.startTime)}
        </div>
        <div className="type-figure text-[13px] leading-[18px] text-[var(--muted)] mt-0.5 whitespace-nowrap">
          {formatClock(event.endTime)}
        </div>
      </div>
      <div
        className={cn("w-[3px] shrink-0 rounded-full", eventAccent(event.type))}
      />
      <div className="flex-1 min-w-0">
        <div className="text-[16px] leading-[22px] font-semibold tracking-[-0.01em] truncate">
          {event.title}
        </div>
        <div className="text-[14px] leading-5 text-[var(--ink-2)] mt-1.5 flex items-center gap-2 min-w-0">
          <EventTypeTag type={event.type} className="shrink-0" />
          <span className="truncate">{event.customer?.name ?? ""}</span>
        </div>
        {event.address ? (
          <div className="text-[14px] leading-5 text-[var(--muted)] mt-2 flex items-start gap-1.5 min-w-0">
            <MapPinIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
            <span className="min-w-0 [overflow-wrap:anywhere]">
              {event.address}
            </span>
          </div>
        ) : null}
        {event.assignees.length > 0 ? (
          <div className="flex items-center mt-2.5 -space-x-1">
            {event.assignees.map((a) => (
              <CrewAvatar key={a.id} name={a.name} size="md" />
            ))}
          </div>
        ) : null}
      </div>
    </button>
  );
}
