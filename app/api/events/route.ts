import { apiRoute } from "@/lib/api/route";
import { hasMinRole } from "@/lib/auth/permissions";
import { eventCreateSchema } from "@/lib/events/schema";
import { createEvent, listEvents } from "@/lib/repositories";
import { crewText } from "@/lib/schedule/workOrder";
import { requireSession } from "@/lib/tenant";

export const GET = apiRoute(async ({ orgId }) => {
  const { user } = await requireSession();
  const events = await listEvents(orgId);
  if (hasMinRole(user.role, "lead")) return events;

  // Team still shows the schedule. Only assignments have site details and
  // a work order, and crew never need the office record links.
  return events.map((event) => {
    const assigned = event.assignees.some((person) => person.id === user.id);
    return {
      id: event.id,
      orgId: event.orgId,
      type: event.type,
      title: crewText(event.title) ?? "Scheduled event",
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
