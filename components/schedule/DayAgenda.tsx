"use client";

import { EventCard } from "@/components/schedule/EventCard";
import { cn } from "@/lib/cn";
import type { CalEvent } from "@/lib/hooks/useEvents";
import type { AgendaSection } from "@/lib/schedule/agenda";

export function DayAgenda({
  sections,
  onOpenEvent,
}: {
  sections: AgendaSection[];
  onOpenEvent: (event: CalEvent) => void;
}) {
  return (
    <div className="@container pt-2 pb-6 max-w-[680px] mx-auto w-full">
      {sections.map((section) => (
        <section key={section.date} className="mb-2">
          <h2
            className={cn(
              "text-[14px] leading-5 font-semibold pt-3",
              section.isToday ? "text-[var(--accent-ink)]" : "text-[var(--ink)]"
            )}
          >
            {section.label}
          </h2>
          {section.events.length > 0 ? (
            <div className="grid gap-2.5 @[560px]:grid-cols-2 @[560px]:gap-3 mt-2.5 pb-1">
              {section.events.map((e) => (
                <EventCard
                  key={e.id}
                  event={e as CalEvent}
                  onOpen={onOpenEvent}
                />
              ))}
            </div>
          ) : (
            <p className="text-[14px] leading-5 text-[var(--muted)] py-3 border-b border-[var(--line)]">
              No jobs
            </p>
          )}
        </section>
      ))}
    </div>
  );
}
