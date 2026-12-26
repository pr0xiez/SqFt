import { hasMinRole } from "@/lib/auth/permissions";
import { resolveQty } from "@/lib/estimateView/compute";
import { toRoomItem } from "@/lib/estimateView/fromPrisma";
import { decisionSnapshot } from "@/lib/estimateView/lockedPricing";
import { snapshotRoomItems } from "@/lib/estimateView/parseSnapshot";
import { prisma } from "@/lib/prisma";
import { crewText, type WorkOrder } from "@/lib/schedule/workOrder";
import {
  estTotalArea,
  parseQtyMode,
  roomSegments,
  roomSqft,
} from "@/lib/utils";

export async function getWorkOrder(
  id: number,
  user: { id: string; orgId: string; role: string }
): Promise<WorkOrder | null> {
  const { orgId } = user;
  if (!orgId || !user.id || !hasMinRole(user.role, "crew")) return null;
  const job = await prisma.event.findFirst({
    where: {
      id,
      orgId,
      type: "job",
      ...(user.role === "crew" && {
        assignees: { some: { id: user.id, orgId, archived: false } },
      }),
      estimate: {
        orgId,
        siteMeasure: { orgId, location: { orgId, customer: { orgId } } },
      },
    },
    select: {
      title: true,
      date: true,
      endDate: true,
      startTime: true,
      endTime: true,
      notes: true,
      estimate: {
        select: {
          status: true,
          approval: { select: { snapshot: true } },
          estimateEvents: {
            where: { type: { in: ["declined", "superseded"] } },
            orderBy: { createdAt: "desc" },
            take: 1,
            select: { metadata: true },
          },
          siteMeasure: {
            select: {
              location: {
                select: {
                  address: true,
                  customer: { select: { name: true, phone: true } },
                },
              },
              items: {
                orderBy: { sortOrder: "asc" },
                select: {
                  id: true,
                  type: true,
                  name: true,
                  w: true,
                  l: true,
                  segments: true,
                  note: true,
                  text: true,
                },
              },
            },
          },
          lineItems: {
            orderBy: { sortOrder: "asc" },
            select: {
              id: true,
              name: true,
              description: true,
              qty: true,
              qtyMode: true,
              linkedRoomIds: true,
              wastePct: true,
              unitLabel: true,
            },
          },
        },
      },
    },
  });
  if (!job?.estimate) return null;
  const { estimate } = job;
  const { location } = estimate.siteMeasure;
  const frozen = decisionSnapshot(estimate);
  const items = frozen
    ? snapshotRoomItems(frozen)
    : estimate.siteMeasure.items.map(toRoomItem);
  const notes = [crewText(job.notes)];
  const rooms: WorkOrder["rooms"] = [];
  for (const item of items) {
    if (item.type === "note") {
      notes.push(crewText(item.text));
    } else {
      rooms.push({
        id: item.id,
        name: crewText(item.name) ?? "Room",
        boxes: roomSegments(item),
        sqft: roomSqft(item),
        note: crewText(item.note),
      });
    }
  }
  const lines = frozen?.lineItems ?? estimate.lineItems;
  const scope: WorkOrder["scope"] = [];
  for (const line of lines) {
    const name = crewText(line.name);
    if (!name) continue;
    scope.push({
      id: line.id,
      name,
      description: crewText(line.description),
      quantity:
        "effectiveQty" in line
          ? line.effectiveQty
          : resolveQty({ ...line, qtyMode: parseQtyMode(line.qtyMode) }, items),
      unit: crewText(line.unitLabel) ?? "",
    });
  }
  return {
    title: crewText(job.title) ?? "Installation",
    date: job.date.toISOString().slice(0, 10),
    endDate: job.endDate?.toISOString().slice(0, 10) ?? null,
    startTime: job.startTime,
    endTime: job.endTime,
    customer: crewText(location.customer.name) ?? "Customer",
    phone: crewText(location.customer.phone),
    address: crewText(location.address),
    notes: notes.filter((note): note is string => !!note),
    area: estTotalArea(items),
    rooms,
    scope,
  };
}
