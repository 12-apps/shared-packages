/**
 * The zod schema for a saved view's stored shape (FUT-4867), in a neutral file
 * so the web and native `./wire` entries both re-export one schema. Only those
 * entries import it: `zod` is an optional peer.
 */
import { z } from "zod";

import { DATA_VIEWS_LAYOUTS, type DataViewsLayout } from "./data-views-types";
import type { DataViewStateWire } from "./data-views-wire";

/** A range bound: a number for a `number` field, an `AAAA-MM-DD` day for a `day` one. */
const rangeBound = z.union([z.number(), z.string()]);

/**
 * Every layout this build renders, as a closed enum — derived from
 * `DATA_VIEWS_LAYOUTS`, so a layout added there is accepted here too.
 */
const layoutSchema = z.enum(DATA_VIEWS_LAYOUTS as readonly [DataViewsLayout, ...DataViewsLayout[]]);

/**
 * A saved view's state as stored: strict at every depth, every key declared.
 * `pills` and `ranges` are keyed lists (`{ field, … }`), never records keyed by
 * any string — the shape {@link toDataViewStateWire} writes.
 *
 * @request-input — a host validates a saved view's create/update body with it.
 */
export const dataViewStateWireSchema = z.strictObject({
  search: z.string(),
  pills: z.array(z.strictObject({ field: z.string().min(1), values: z.array(z.string()) })),
  ranges: z
    .array(
      z.strictObject({
        field: z.string().min(1),
        min: rangeBound.optional(),
        max: rangeBound.optional(),
      }),
    )
    .optional(),
  sortBy: z.array(z.strictObject({ id: z.string(), dir: z.enum(["asc", "desc"]).nullable() })),
  visibleColumns: z.array(z.string()),
  order: z.array(z.string()).optional(),
  scope: z.string().optional(),
  scopes: z.array(z.string()).optional(),
  layout: layoutSchema.optional(),
}) satisfies z.ZodType<DataViewStateWire>;
