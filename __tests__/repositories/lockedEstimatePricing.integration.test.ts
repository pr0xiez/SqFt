import { expect, it } from "vitest";
import { getApprovedEstimateRevenueRows } from "@/lib/dashboard/approvedRevenue";
import { fromPrismaEstimate } from "@/lib/estimateView";
import { snapshotEstimate } from "@/lib/estimateView/snapshot";
import { prisma } from "@/lib/prisma";
import { approveEstimateByToken } from "@/lib/repositories/estimateApprovalRepo";
import {
  declineEstimateByToken,
  getEstimate,
  saveEstimate,
} from "@/lib/repositories/estimateRepo";
import {
  buildInvoiceProrationSource,
  createInvoice,
  getInvoiceForSend,
} from "@/lib/repositories/invoiceRepo";
import { saveSiteMeasure } from "@/lib/repositories/siteMeasureRepo";

it.skipIf(!process.env.VITEST_DB_AVAILABLE)(
  "keeps locked prices, deposit invoices and revenue after resizing and deleting rooms",
  async () => {
    const { id: orgId } = await prisma.organization.create({
      data: { name: "Test", slug: `frozen-${Date.now()}` },
    });
    try {
      const customer = await prisma.customer.create({
        data: { name: "Test", orgId },
      });
      const location = await prisma.location.create({
        data: { customerId: customer.id, orgId, address: "Test" },
      });
      const { id: siteMeasureId } = await prisma.siteMeasure.create({
        data: { orgId, locationId: location.id },
      });
      const measure = await saveSiteMeasure(siteMeasureId, orgId, {
        items: [
          { type: "room", name: "Living Room", l: 20, w: 12, sortOrder: 0 },
          { type: "room", name: "Hall", l: 12, w: 5, sortOrder: 1 },
        ],
      });
      if (!measure) throw Error("Missing measure");
      const [living, hall] = measure.items.map(
        ({ id, name, w, l, type, sortOrder }) => ({
          id,
          name,
          w,
          l,
          type,
          sortOrder,
        })
      );
      async function price(estimateNumber: number) {
        const { id } = await prisma.estimate.create({
          data: { orgId, siteMeasureId, estimateNumber },
        });
        const estimate = await saveEstimate(id, orgId, {
          depositPct: 0.3,
          lineItems: [
            {
              name: "Oak",
              rate: 6.25,
              wastePct: 10,
              qtyMode: "linked_area",
              linkedRoomIds: [living.id, hall.id],
            },
            { name: "Trim", qty: 3, rate: 19.99, sortOrder: 1 },
          ],
        });
        if (!estimate) throw Error("Missing estimate");
        return estimate;
      }
      const approved = await price(1);
      const declined = await price(2);
      const meta = { ip: null, userAgent: null };
      expect(
        await declineEstimateByToken(declined.id, { ...meta, reason: null })
      ).toBe("ok");
      const snapshot = snapshotEstimate(fromPrismaEstimate(approved), {
        estimateNumber: 1,
        date: approved.date,
        customer: null,
        org: {
          name: "Test",
          phone: null,
          address: null,
          logo: null,
          licenseNumber: null,
        },
      });
      expect(
        await approveEstimateByToken({
          ...meta,
          estimateId: approved.id,
          snapshot,
        })
      ).toBe("ok");
      const resized = { ...living, l: 21 };
      for (const items of [[resized, hall], [resized], []]) {
        await saveSiteMeasure(siteMeasureId, orgId, { items });
        for (const { id } of [approved, declined]) {
          const row = await getEstimate(id, orgId);
          if (!row) throw Error("Missing row");
          expect(buildInvoiceProrationSource(row)).toMatchObject({
            view: {
              total: 2122.47,
              deposit: 636.74,
              lines: [
                { effectiveQty: 330, subtotal: 2062.5 },
                { subtotal: 59.97 },
              ],
            },
          });
        }
        expect(
          await getApprovedEstimateRevenueRows(orgId, { gte: new Date(0) })
        ).toMatchObject([{ total: 2122.47 }]);
      }
      const invoice = await createInvoice(orgId, {
        estimateId: approved.id,
        pct: 0.3,
      });
      if (!invoice) throw Error("Missing draft");
      expect(invoice.amount).toBe(636.74);
      const source = await getInvoiceForSend(invoice.id, orgId);
      if (!source) throw Error("Missing source");
      expect(buildInvoiceProrationSource(source.estimate)).toMatchObject({
        view: {
          total: 2122.47,
          lines: [{ subtotal: 2062.5 }, { subtotal: 59.97 }],
        },
        lineMeta: [{ name: "Oak" }, { name: "Trim" }],
      });
    } finally {
      await prisma.organization.delete({ where: { id: orgId } });
    }
  }
);
