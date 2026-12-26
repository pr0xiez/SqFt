import { expect, it } from "vitest";
import { getApprovedEstimateRevenueRows } from "@/lib/dashboard/approvedRevenue";
import { fromPrismaEstimate } from "@/lib/estimateView";
import { estimatePriceVersion } from "@/lib/estimateView/priceVersion";
import { prisma } from "@/lib/prisma";
import { approveEstimateByToken } from "@/lib/repositories/estimateApprovalRepo";
import {
  declineEstimateByToken,
  getEstimate,
  reviseEstimate,
  rotateApprovalToken,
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
      data: {
        name: "Test",
        slug: `frozen-${Date.now()}`,
        nextEstimateNumber: 3,
      },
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
      const token = await rotateApprovalToken(approved.id, orgId);
      if (!token) throw Error("Missing review link");
      expect(
        await approveEstimateByToken({
          ...meta,
          token,
          priceVersion: estimatePriceVersion(
            token,
            fromPrismaEstimate(approved)
          ),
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
      async function checkOriginalBreakdown(invoiceId: number) {
        const source = await getInvoiceForSend(invoiceId, orgId);
        if (!source) throw Error("Missing source");
        expect(buildInvoiceProrationSource(source.estimate)).toMatchObject({
          view: {
            total: 2122.47,
            lines: [{ subtotal: 2062.5 }, { subtotal: 59.97 }],
          },
          lineMeta: [{ name: "Oak" }, { name: "Trim" }],
        });
      }
      await checkOriginalBreakdown(invoice.id);

      // The revision starts with the remaining live lines. A stale approval
      // must leave the original price and deposit in place.
      const revision = await reviseEstimate(approved.id, orgId);
      if (!revision) throw Error("Missing revision");
      const link = await rotateApprovalToken(revision.id, orgId);
      const draft = await getEstimate(revision.id, orgId);
      if (!link || !draft) throw Error("Missing review");
      const stale = estimatePriceVersion(link, fromPrismaEstimate(draft));
      const updated = await saveEstimate(revision.id, orgId, {
        lineItems: [{ name: "Revised install", qty: 1, rate: 2322.47 }],
      });
      if (!updated) throw Error("Missing revised price");
      const approve = (priceVersion: string) =>
        approveEstimateByToken({ ...meta, token: link, priceVersion });
      expect(await approve(stale)).toBe("changed");
      expect(
        await getApprovedEstimateRevenueRows(orgId, { gte: new Date(0) })
      ).toMatchObject([{ total: 2122.47 }]);
      expect(
        await approve(estimatePriceVersion(link, fromPrismaEstimate(updated)))
      ).toBe("ok");
      expect(
        await getApprovedEstimateRevenueRows(orgId, { gte: new Date(0) })
      ).toMatchObject([{ total: 2322.47 }]);
      expect(await getEstimate(approved.id, orgId)).toMatchObject({
        status: "superseded",
      });
      await checkOriginalBreakdown(invoice.id);
      await expect(
        createInvoice(orgId, { estimateId: revision.id, amount: 1685.74 })
      ).rejects.toMatchObject({ code: "INVOICE_OVERBILL", unbilled: 1685.73 });
    } finally {
      await prisma.organization.delete({ where: { id: orgId } });
    }
  }
);
