import { apiRoute } from "@/lib/api/route";
import { hasMinRole } from "@/lib/auth/permissions";
import { eventCreateSchema } from "@/lib/events/schema";
import { createEvent, listEvents } from "@/lib/repositories";
import { crewText } from "@/lib/schedule/workOrder";
import { requireSession } from "@/lib/tenant";

// Job titles often contain a customer name or address, even when auto-generated.
const teamTitle = {
  job: "Scheduled job",
  visit: "Scheduled visit",
  other: "Scheduled event",
};

export const GET = apiRoute(async ({ orgId }) => {
  const { user } = await requireSession();
  const events = await listEvents(orgId);
  if (hasMinRole(user.role, "lead")) return events;

  // Team still shows the schedule. Only assignments have site details and
  // a work order, and crew never need the office record links.
  return events.map((event) => {
    const assigned = event.assignees.some((person) => person.id === user.id);
    const type =
      event.type === "job" || event.type === "visit" ? event.type : "other";
    return {
      id: event.id,
      orgId: event.orgId,
      type,
      title: (assigned ? crewText(event.title) : null) ?? teamTitle[type],
      date: event.date,
      endDate: event.endDate,
      startTime: event.startTime,
      endTime: event.endTime,
      createdAt: event.createdAt,
      assignees: event.assignees.map(({ id, name }) => ({
        id,
        name: crewText(name) ?? "Crew",
      })),
      customer:
        assigned && event.customer
          ? {
              id: event.customer.id,
              name: crewText(event.customer.name) ?? "Customer",
              phone: crewText(event.customer.phone),
            }
          : null,
      address: assigned ? crewText(event.address) : null,
      notes: assigned ? crewText(event.notes) : null,
      canOpenWorkOrder:
        assigned && event.type === "job" && event.estimateId != null,
    };
  });
});

export const POST = apiRoute(
  { minRole: "lead", input: eventCreateSchema, status: 201 },
  async ({ orgId, input }) => {
    const { endDate, assigneeIds, ...rest } = input;

    // createEvent org-validates assigneeIds itself (see eventRepo's
    // assertAssigneesInOrg) — no need to duplicate the check here.
    return createEvent(orgId, {
      ...rest,
      date: new Date(rest.date),
      ...(endDate ? { endDate: new Date(endDate) } : {}),
      ...(assigneeIds ? { assigneeIds } : {}),
    });
  }
);
