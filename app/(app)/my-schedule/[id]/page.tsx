import { notFound } from "next/navigation";
import { Card } from "@/components/ui/Card";
import { MapPinIcon, PhoneIcon } from "@/components/ui/icons";
import { BackLink, PageHeader } from "@/components/ui/PageHeader";
import { getWorkOrder } from "@/lib/repositories/workOrderRepo";
import { parseRouteId } from "@/lib/routeParams";
import {
  formatClock,
  formatSectionLabel,
  mapsHref,
} from "@/lib/schedule/agenda";
import { requireSession } from "@/lib/tenant";
import { timeToMinutes } from "@/lib/utils";

export const metadata = {
  title: "Work order",
  description: "Scheduled work, site details and rooms",
};

const figures = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 });
const contactLink =
  "flex items-center gap-2 min-h-11 font-medium text-[var(--accent-ink)] [&_svg]:size-5 [&_svg]:shrink-0";

export default async function WorkOrderPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { user } = await requireSession();
  const job = await getWorkOrder(parseRouteId((await params).id), user);
  if (!job) notFound();
  const { date, endDate, startTime, endTime, rooms } = job;
  const days = (Date.parse(endDate ?? date) - Date.parse(date)) / 86400000;
  const hours =
    days * 24 + (timeToMinutes(endTime) - timeToMinutes(startTime)) / 60;

  return (
    <div className="mx-auto max-w-[760px] [overflow-wrap:anywhere]">
      <PageHeader
        kicker={<BackLink href="/my-schedule">My Schedule</BackLink>}
        title={job.title}
        meta={
          <>
            <span className="font-medium text-[var(--accent-ink)]">
              Work order
            </span>
            <span>
              {formatSectionLabel(date)} · {formatClock(startTime)} –{" "}
              {endDate &&
                endDate !== date &&
                `${formatSectionLabel(endDate)} · `}
              {formatClock(endTime)}
            </span>
            <span>
              {figures.format(hours)} {hours === 1 ? "hour" : "hours"}
            </span>
          </>
        }
        className="mb-4 md:mb-5"
      />
      <div className="grid gap-4">
        <Card>
          <h2 className="type-heading">{job.customer}</h2>
          <div className="flex flex-wrap items-center justify-between gap-x-4">
            {job.address && (
              <a
                className={contactLink}
                href={mapsHref(job.address)}
                target="_blank"
                rel="noopener noreferrer"
              >
                <MapPinIcon aria-hidden="true" />
                {job.address}
              </a>
            )}
            {job.phone && (
              <a className={contactLink} href={`tel:${job.phone}`}>
                <PhoneIcon aria-hidden="true" />
                {job.phone}
              </a>
            )}
          </div>
          {job.notes.length > 0 && (
            <div className="border-t border-[var(--line)] mt-1 pt-3">
              <h3 className="type-label mb-1">Job notes</h3>
              <p className="whitespace-pre-wrap">{job.notes.join("\n")}</p>
            </div>
          )}
        </Card>
        <Card
          id="rooms"
          className="scroll-mt-4"
          title={`${rooms.length} ${rooms.length === 1 ? "room" : "rooms"}`}
          action={
            <span className="text-lg font-semibold">
              <span className="type-figure">{figures.format(job.area)}</span> sq
              ft
            </span>
          }
        >
          {!rooms.length && <p>No rooms recorded.</p>}
          <ul className="divide-y divide-[var(--line)]">
            {rooms.map((room) => (
              <li key={room.id} className="py-3 first:pt-0 last:pb-0">
                <div className="flex justify-between gap-4">
                  <div className="font-medium">{room.name}</div>
                  <div className="shrink-0">
                    <span className="type-figure">
                      {figures.format(room.sqft)}
                    </span>{" "}
                    sq ft
                  </div>
                </div>
                <div className="text-sm text-[var(--muted)]">
                  {room.boxes
                    .map(({ w, l }) => `${w ?? "?"} ft × ${l ?? "?"} ft`)
                    .join(" + ")}
                </div>
                {room.note && (
                  <p className="mt-1 text-[var(--ink-2)] whitespace-pre-wrap">
                    {room.note}
                  </p>
                )}
              </li>
            ))}
          </ul>
        </Card>
        {job.scope.length > 0 && (
          <Card title="Work and materials">
            <ul className="divide-y divide-[var(--line)]">
              {job.scope.map((line) => (
                <li key={line.id} className="py-3 first:pt-0 last:pb-0">
                  <div className="flex justify-between gap-3">
                    <span className="font-medium">{line.name}</span>
                    {line.quantity != null && (
                      <span>
                        <span className="type-figure">
                          {figures.format(line.quantity)}
                        </span>{" "}
                        {line.unit}
                      </span>
                    )}
                  </div>
                  {line.description && (
                    <p className="text-[var(--ink-2)] whitespace-pre-wrap">
                      {line.description}
                    </p>
                  )}
                </li>
              ))}
            </ul>
          </Card>
        )}
      </div>
    </div>
  );
}
