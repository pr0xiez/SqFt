import { isDeepStrictEqual } from "node:util";
import { Prisma } from "@/app/generated/prisma/client";
import { ConflictError } from "@/lib/api/errors";
import type { Paginated } from "@/lib/pagination/types";
import { prisma } from "@/lib/prisma";
import { assertDeletable } from "@/lib/repositories/deleteGuards";
import { reconcileEstimatesForRoomChange } from "@/lib/repositories/estimateRepo";
import { buildSearchWhere } from "@/lib/repositories/search";
import type { RoomSave } from "@/lib/siteMeasures/schema";
import type { SortDirection } from "@/lib/sort";
import type { RoomSegment } from "@/lib/utils";

/** A site measure's estimates, newest first, as the list and detail views show
 *  them (the client's `SiteMeasureEstimateSummary`). */
const ESTIMATE_SUMMARIES = {
  orderBy: { createdAt: "desc" },
  select: {
    id: true,
    estimateNumber: true,
    status: true,
    date: true,
    createdAt: true,
    _count: { select: { lineItems: true } },
  },
} satisfies Prisma.SiteMeasure$estimatesArgs;

const SITE_MEASURE_LIST_INCLUDE = {
  location: {
    select: {
      id: true,
      address: true,
      label: true,
      customer: { select: { id: true, name: true } },
    },
  },
  estimates: ESTIMATE_SUMMARIES,
  _count: { select: { items: true, estimates: true } },
} satisfies Prisma.SiteMeasureInclude;

export type SiteMeasureWithCustomerAndCount = Prisma.SiteMeasureGetPayload<{
  include: typeof SITE_MEASURE_LIST_INCLUDE;
}>;

const SITE_MEASURE_DETAILS = {
  location: { include: { customer: true } },
  items: { orderBy: { sortOrder: "asc" } },
  estimates: ESTIMATE_SUMMARIES,
} satisfies Prisma.SiteMeasureInclude;

export type SiteMeasureWithDetails = Prisma.SiteMeasureGetPayload<{
  include: typeof SITE_MEASURE_DETAILS;
}>;

type SiteMeasureItemInput = Omit<
  Prisma.SiteMeasureItemUncheckedCreateInput,
  "id" | "siteMeasureId" | "segments"
> & {
  id?: number;
  segments?: RoomSegment[] | null;
};

/** Canonicalize a room's dimensions at the write boundary so the DB never
 *  holds two competing sources of truth: a single box is stored as the legacy
 *  scalar w/l (segments NULL — old readers and rollbacks keep working), and
 *  only a genuine multi-box room stores `segments` (scalars NULL). */
export function canonicalizeRoomDims(
  item: Omit<SiteMeasureItemInput, "id">
): Omit<SiteMeasureItemInput, "id"> {
  if (item.type !== "room" || item.segments == null) return item;
  if (item.segments.length <= 1) {
    const box = item.segments[0];
    return {
      ...item,
      w: box?.w ?? null,
      l: box?.l ?? null,
      segments: null,
    };
  }
  return { ...item, w: null, l: null };
}

export type SiteMeasurePatch = {
  locationId?: number;
  items?: SiteMeasureItemInput[];
  roomSave?: RoomSave;
};

export type SiteMeasureSortKey = "id" | "customer" | "date";
export type SiteMeasureStatusFilter =
  | "all"
  | "empty"
  | "measured"
  | "estimated";

export interface ListSiteMeasuresParams {
  page: number;
  perPage: number;
  sort: { key: SiteMeasureSortKey; direction: SortDirection };
  q: string;
  status: SiteMeasureStatusFilter;
}

/** Existence-filter bucket for a site-measure status. A "room" is a
 *  SiteMeasureItem with type "room"; "measured" means at least one room but no
 *  estimates, "estimated" means rooms + at least one estimate. */
function siteMeasureStatusWhere(
  status: SiteMeasureStatusFilter
): Prisma.SiteMeasureWhereInput {
  switch (status) {
    case "empty":
      return { items: { none: { type: "room" } } };
    case "measured":
      return { items: { some: { type: "room" } }, estimates: { none: {} } };
    case "estimated":
      return { items: { some: { type: "room" } }, estimates: { some: {} } };
    default:
      return {};
  }
}

function siteMeasureOrderBy(
  sort: ListSiteMeasuresParams["sort"]
): Prisma.SiteMeasureOrderByWithRelationInput {
  const dir = sort.direction;
  if (sort.key === "id") return { id: dir };
  if (sort.key === "customer") return { location: { customer: { name: dir } } };
  return { date: dir };
}

function siteMeasureSearchWhere(
  q: string
): Prisma.SiteMeasureWhereInput | null {
  return buildSearchWhere<Prisma.SiteMeasureWhereInput>(q, {
    customerName: (cleaned) => ({
      location: {
        customer: { name: { contains: cleaned, mode: "insensitive" } },
      },
    }),
    number: (n) => ({ siteMeasureNumber: n }),
  });
}

export async function listSiteMeasures(
  orgId: string,
  params: ListSiteMeasuresParams
): Promise<Paginated<SiteMeasureWithCustomerAndCount>> {
  const where: Prisma.SiteMeasureWhereInput = {
    orgId,
    ...siteMeasureStatusWhere(params.status),
  };
  const search = siteMeasureSearchWhere(params.q);
  if (search) where.OR = search.OR;

  const facetWhere = (
    status: SiteMeasureStatusFilter
  ): Prisma.SiteMeasureWhereInput => ({
    orgId,
    ...siteMeasureStatusWhere(status),
  });

  const [items, total, all, empty, measured, estimated] =
    await prisma.$transaction([
      prisma.siteMeasure.findMany({
        where,
        orderBy: siteMeasureOrderBy(params.sort),
        skip: (params.page - 1) * params.perPage,
        take: params.perPage,
        include: SITE_MEASURE_LIST_INCLUDE,
      }),
      prisma.siteMeasure.count({ where }),
      prisma.siteMeasure.count({ where: facetWhere("all") }),
      prisma.siteMeasure.count({ where: facetWhere("empty") }),
      prisma.siteMeasure.count({ where: facetWhere("measured") }),
      prisma.siteMeasure.count({ where: facetWhere("estimated") }),
    ]);

  return { items, total, facets: { all, empty, measured, estimated } };
}

export async function getSiteMeasure(
  id: number,
  orgId: string
): Promise<SiteMeasureWithDetails | null> {
  return prisma.siteMeasure.findFirst({
    where: { id, orgId },
    include: SITE_MEASURE_DETAILS,
  });
}

export async function createSiteMeasure(
  orgId: string,
  data: Omit<
    Prisma.SiteMeasureUncheckedCreateInput,
    "orgId" | "siteMeasureNumber"
  >
) {
  return prisma.$transaction(async (tx) => {
    // The location must belong to the caller's org — otherwise a site measure
    // could be attached to another tenant's location (mirrors createEstimate).
    const location = await tx.location.findFirst({
      where: { id: data.locationId, orgId },
      select: { id: true },
    });
    if (!location) return null;

    // Atomically reserve the next number. The increment-returning update locks
    // the Organization row, so concurrent creates can't allocate the same
    // number (a plain findUnique read does not lock under READ COMMITTED).
    const org = await tx.organization.update({
      where: { id: orgId },
      data: { nextSiteMeasureNumber: { increment: 1 } },
      select: { nextSiteMeasureNumber: true },
    });
    const siteMeasureNumber = org.nextSiteMeasureNumber - 1;
    return tx.siteMeasure.create({
      data: { ...data, orgId, siteMeasureNumber },
    });
  });
}

export async function saveSiteMeasure(
  id: number,
  orgId: string,
  patch: SiteMeasurePatch
): Promise<SiteMeasureWithDetails | null> {
  const { items, roomSave, ...topLevel } = patch;

  return prisma.$transaction(async (tx) => {
    // Re-pointing to a location must stay within the caller's org.
    if (topLevel.locationId !== undefined) {
      const location = await tx.location.findFirst({
        where: { id: topLevel.locationId, orgId },
        select: { id: true },
      });
      if (!location) return null;
    }

    const read = () =>
      tx.siteMeasure.findFirst({
        where: { id, orgId },
        include: SITE_MEASURE_DETAILS,
      });
    if (items === undefined && topLevel.locationId !== undefined) {
      const result = await tx.siteMeasure.updateMany({
        where: { id, orgId },
        data: topLevel,
      });
      if (!result.count) return null;
    }

    if (items !== undefined) {
      // Compare only after taking the org-scoped parent lock. A page-exit
      // flush may reach us before the autosave it supersedes.
      const [current] = await tx.$queryRaw<
        { roomEditor: string | null; roomRevision: number }[]
      >`SELECT "roomEditor", "roomRevision" FROM "SiteMeasure"
      WHERE id = ${id} AND "orgId" = ${orgId} FOR UPDATE`;
      if (!current) return null;
      if (roomSave) {
        if (current.roomEditor === roomSave.editorId) {
          if (roomSave.revision <= current.roomRevision) return read();
        } else if (roomSave.baseRevision !== current.roomRevision) {
          throw new ConflictError(
            "Rooms changed in another editor. Reload before editing again."
          );
        }
      }
      await tx.siteMeasure.updateMany({
        where: { id, orgId },
        data: {
          ...topLevel,
          roomEditor: roomSave?.editorId ?? null,
          roomRevision: roomSave?.revision ?? { increment: 1 },
        },
      });

      // Upsert by id so surviving rooms keep their ids (LineItem.linkedRoomIds
      // references them with no FK); only genuinely removed rooms are deleted.
      const existing = await tx.siteMeasureItem.findMany({
        where: { siteMeasureId: id },
        select: {
          id: true,
          clientKey: true,
          type: true,
          w: true,
          l: true,
          segments: true,
        },
      });
      const byId = new Map(existing.map((row) => [row.id, row]));
      const remaining = new Set(byId.keys());
      const byKey = new Map(
        existing
          .filter((row) => row.clientKey)
          .map((row) => [row.clientKey, row])
      );
      const resizedIds: number[] = [];
      const toCreate: Prisma.SiteMeasureItemCreateManyInput[] = [];
      for (const { id: itemId, ...item } of items) {
        const { segments, ...rest } = canonicalizeRoomDims(item);
        const segJson =
          segments == null
            ? undefined
            : (segments as unknown as Prisma.InputJsonValue);
        // Editor ids are outside the Postgres serial range. A retry can
        // still carry one after the first request committed and lost its reply.
        const clientKey =
          itemId !== undefined && (itemId > 2147483647 || itemId < 0)
            ? `${roomSave?.editorId ?? "legacy"}/${itemId}`
            : undefined;
        const previous = clientKey
          ? byKey.get(clientKey)
          : itemId === undefined
            ? undefined
            : byId.get(itemId);
        if (previous) {
          if (!remaining.delete(previous.id)) {
            throw new ConflictError("A room was submitted twice.");
          }
          if (
            previous.type !== rest.type ||
            previous.w !== (rest.w ?? null) ||
            previous.l !== (rest.l ?? null) ||
            !isDeepStrictEqual(previous.segments, segments ?? null)
          ) {
            resizedIds.push(previous.id);
          }
          await tx.siteMeasureItem.update({
            where: { id: previous.id, siteMeasureId: id },
            data: {
              ...rest,
              // canonicalizeRoomDims nulls segments for single-box rooms;
              // clear the stored JSON rather than leaving it unchanged.
              segments: segJson ?? Prisma.DbNull,
            },
          });
        } else {
          toCreate.push({
            ...rest,
            clientKey,
            siteMeasureId: id,
            segments: segJson,
          });
        }
      }
      const removedIds = [...remaining];
      if (removedIds.length > 0) {
        await tx.siteMeasureItem.deleteMany({
          where: { siteMeasureId: id, id: { in: removedIds } },
        });
      }
      if (toCreate.length > 0) {
        await tx.siteMeasureItem.createMany({ data: toCreate });
      }
      if (removedIds.length || resizedIds.length) {
        await reconcileEstimatesForRoomChange(
          tx,
          id,
          orgId,
          removedIds,
          resizedIds
        );
      }
    }
    return read();
  });
}

export interface SiteMeasureCreationCounts {
  total: number;
  thisWeek: number;
  lastWeek: number;
}

/** Site-measure creation counts for the dashboard's site-measures KPI. */
export async function getSiteMeasureCreationCounts(
  orgId: string,
  weekAgo: Date,
  twoWeeksAgo: Date
): Promise<SiteMeasureCreationCounts> {
  const [total, thisWeek, lastWeek] = await Promise.all([
    prisma.siteMeasure.count({ where: { orgId } }),
    prisma.siteMeasure.count({
      where: { orgId, createdAt: { gte: weekAgo } },
    }),
    prisma.siteMeasure.count({
      where: { orgId, createdAt: { gte: twoWeeksAgo, lt: weekAgo } },
    }),
  ]);
  return { total, thisWeek, lastWeek };
}

/**
 * Delete a site measure. The cascade reaches every descendant estimate (and
 * Estimate→Invoice→Payment is also Cascade), so this refuses — like
 * deleteEstimate — while a descendant estimate has scheduled Events or any
 * invoice. Otherwise deleting a site measure would bypass the guards that
 * deleting the estimate itself enforces.
 */
export async function deleteSiteMeasure(
  id: number,
  orgId: string
): Promise<boolean> {
  return prisma.$transaction(async (tx) => {
    await assertDeletable(tx, orgId, { estimate: { siteMeasureId: id } });
    const result = await tx.siteMeasure.deleteMany({ where: { id, orgId } });
    return result.count > 0;
  });
}
