import { expect, it } from "vitest";
import { snapshotPricing } from "@/lib/estimateView/snapshot";
import { prisma } from "@/lib/prisma";
import { createUser } from "@/lib/repositories/userRepo";
import { getWorkOrder } from "@/lib/repositories/workOrderRepo";

it.skipIf(!process.env.VITEST_DB_AVAILABLE)(
  "only assigned crew can read the job, with frozen geometry and no office fields",
  async () => {
    const makeOrg = () =>
      prisma.organization.create({
        data: { name: "Flooring", slug: crypto.randomUUID() },
      });
    const { id: orgId } = await makeOrg();
    const other = await makeOrg();
    try {
      const installer = await createUser(orgId, {
        name: "Installer",
        role: "crew",
        email: "crew@example.test",
        password: crypto.randomUUID(),
      });
      const user = { id: installer.id, orgId, role: "crew" };
      const customer = await prisma.customer.create({
        data: {
          orgId,
          name: "Test customer",
          phone: "5550100",
          notes: "Office only",
        },
      });
      const location = await prisma.location.create({
        data: { orgId, customerId: customer.id, address: "Test address" },
      });
      const measure = await prisma.siteMeasure.create({
        data: {
          orgId,
          locationId: location.id,
          items: { create: { type: "room", name: "Hall", w: 5, l: 12 } },
        },
        include: { items: true },
      });
      const roomId = measure.items[0].id;
      const estimate = await prisma.estimate.create({
        data: {
          orgId,
          siteMeasureId: measure.id,
          estimateNumber: 1,
          terms: "Office only",
          markupPct: 20,
          depositPct: 0.4,
          lineItems: {
            create: {
              name: "Oak",
              rate: 9876.54,
              qtyMode: "linked_area",
              linkedRoomIds: [roomId],
            },
          },
        },
      });
      const job = await prisma.event.create({
        data: {
          orgId,
          type: "job",
          title: "Installation",
          estimateId: estimate.id,
          date: new Date("2030-01-01"),
          startTime: "08:00",
          endTime: "15:30",
          notes: "Use side gate. Deposit $150.",
          assignees: { connect: { id: user.id } },
        },
      });
      const read = () => getWorkOrder(job.id, user);
      expect(await read()).toMatchObject({
        area: 60,
        scope: [{ name: "Oak", quantity: 60 }],
      });
      const snapshot = snapshotPricing({
        items: [
          {
            id: roomId,
            type: "room",
            name: "Hall",
            segments: [
              { w: 4, l: 5 },
              { w: 6, l: 5 },
            ],
            note: "Keep trim. Rate 35.",
          },
          { id: 2, type: "note", text: "13 treads. Invoice $900." },
        ],
        lineItems: [
          {
            id: 3,
            name: "Oak",
            description: "Glue down. Pay 100 USD.",
            unitLabel: "ft²",
            rate: 9876.54,
            qtyMode: "linked_area",
            wastePct: 0,
            linkedRoomIds: [roomId],
          },
          {
            id: 4,
            name: "Tax",
            unitLabel: "each",
            rate: 70,
            qtyMode: "manual",
            qty: 1,
            wastePct: 0,
            linkedRoomIds: [],
          },
        ],
        markupPct: 15,
        depositPct: 0.4,
      });
      await prisma.estimate.update({
        where: { id: estimate.id },
        data: {
          status: "approved",
          approval: {
            create: { snapshot, ip: "127.0.0.1", userAgent: "Test" },
          },
        },
      });
      expect(await read()).toStrictEqual({
        title: "Installation",
        date: "2030-01-01",
        endDate: null,
        startTime: "08:00",
        endTime: "15:30",
        customer: "Test customer",
        phone: "5550100",
        address: "Test address",
        notes: ["Use side gate.", "13 treads."],
        area: 50,
        rooms: [
          {
            id: roomId,
            name: "Hall",
            boxes: [
              { w: 4, l: 5 },
              { w: 6, l: 5 },
            ],
            sqft: 50,
            note: "Keep trim.",
          },
        ],
        scope: [
          {
            id: 3,
            name: "Oak",
            description: "Glue down.",
            quantity: 50,
            unit: "ft²",
          },
        ],
      });
      expect(
        await getWorkOrder(job.id, { ...user, orgId: other.id, role: "lead" })
      ).toBeNull();
      expect(
        await getWorkOrder(job.id, { ...user, orgId: other.id })
      ).toBeNull();
      expect(
        await getWorkOrder(job.id, { ...user, role: "unknown" })
      ).toBeNull();
      await prisma.event.update({
        where: { id: job.id },
        data: { type: "visit" },
      });
      expect(await read()).toBeNull();
      await prisma.event.update({
        where: { id: job.id },
        data: { type: "job", assignees: { set: [] } },
      });
      expect(await read()).toBeNull();
      expect(
        await getWorkOrder(job.id, { ...user, role: "lead" })
      ).toMatchObject({ area: 50 });
    } finally {
      await prisma.organization.deleteMany({
        where: { id: { in: [orgId, other.id] } },
      });
    }
  }
);
