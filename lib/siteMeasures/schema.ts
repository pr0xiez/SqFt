import { z } from "zod";

const itemSchema = z.object({
  id: z.number().int(),
  type: z.enum(["room", "note"]),
  sortOrder: z.number().int().default(0),
  name: z.string().nullish(),
  // "tri" was dropped along with the triangle room math: the UI never offered
  // it and production data has none, so new writes may only claim "rect".
  shape: z.enum(["rect"]).nullish(),
  w: z.number().nullish(),
  l: z.number().nullish(),
  segments: z
    .array(z.object({ w: z.number().nullish(), l: z.number().nullish() }))
    .nullish(),
  note: z.string().nullish(),
  text: z.string().nullish(),
});

export const estimateCreateSchema = z.object({
  locationId: z.number().int().positive(),
});

const roomSaveSchema = z
  .object({
    editorId: z.uuid(),
    baseRevision: z.int32().nonnegative(),
    revision: z.int32().positive(),
  })
  .refine(({ revision, baseRevision }) => revision > baseRevision);

export type RoomSave = z.infer<typeof roomSaveSchema>;

export const estimateUpdateSchema = z.object({
  locationId: z.number().int().positive().optional(),
  roomSave: roomSaveSchema.optional(),
  items: z
    .array(itemSchema)
    .refine(
      (items) => new Set(items.map((item) => item.id)).size === items.length,
      "Each room or note must have a distinct id"
    )
    .optional(),
});

export const estimateIdParams = z.object({
  id: z.coerce.number().int().positive(),
});

export type SiteMeasureCreateInput = z.infer<typeof estimateCreateSchema>;
export type SiteMeasureUpdateInput = z.infer<typeof estimateUpdateSchema>;
