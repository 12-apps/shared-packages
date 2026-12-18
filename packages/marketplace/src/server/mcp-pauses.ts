import { z } from "zod";

import type { WireMcpTool } from "@12-apps/wiring";

/**
 * The store-card tools (FUT-7393): one read and one bulk write over a
 * marketplace store's closures, authored once and reused as the routes'
 * validators. Every input is STRICT. The store's automatic pause (`pauseStore`) is listed
 * and marked `automatic: true`, and the write refuses to remove it.
 */

const provider = z.string().regex(/^[A-Z][A-Z0-9_]*$/u);
const instant = z.iso.datetime({ offset: true });

/** Which marketplace store to read. */
export const listMarketplacePausesQuery = z.strictObject({ provider });

const createRow = z.strictObject({
  operation: z.literal("create"),
  description: z.string().trim().min(1).max(100),
  start: instant.nullable().optional(),
  end: instant,
});

const removeRow = z.strictObject({
  operation: z.literal("remove"),
  id: z.string().trim().min(1).max(200),
});

/** Create or remove closures, all-or-nothing, `validateOnly` supported. */
export const upsertMarketplacePausesBody = z.strictObject({
  provider,
  validateOnly: z.boolean().optional(),
  rows: z.array(z.discriminatedUnion("operation", [createRow, removeRow])).min(1).max(20),
});

const pauseSchema = z.object({
  id: z.string(),
  description: z.string().nullable(),
  start: z.string().nullable(),
  end: z.string().nullable(),
  automatic: z.boolean(),
});

const storeSchema = z.object({
  provider: z.string(),
  merchant: z.object({ id: z.string(), name: z.string().nullable(), address: z.string().nullable() }),
  status: z.object({ available: z.boolean(), state: z.string(), title: z.string().nullable(), reason: z.string().nullable() }),
  pauses: z.array(pauseSchema),
});

const outcomeSchema = z.union([
  z.object({ operation: z.literal("created"), pause: pauseSchema }),
  z.object({ operation: z.literal("removed"), id: z.string() }),
]);

const PATH = "/admin/{tenantSlug}/marketplace/pauses";

/** The two store-card tools, over the tenant's path params. */
export function marketplacePauseTools<P extends z.ZodType>(params: P) {
  return [
    {
      operationId: "listMarketplacePauses",
      method: "GET",
      path: PATH,
      summary:
        "List every closure (pause) on a store on a marketplace, active or future, live, with the store as the marketplace sees it: its merchant id and name (and its address, unless the host redacts it), and whether it takes orders now (`status.available`) with the marketplace's reason when not. Each closure has `start` and `end` as UTC instants. A closure with `automatic: true` is the store's automatic pause (set and lifted by the store's own system, e.g. when its order queue is full): read-only, it ends by itself. A closure created in the last minute may not be listed yet.",
      tags: ["marketplace"],
      params,
      query: listMarketplacePausesQuery,
      response: z.object({ data: storeSchema }),
      annotations: { readOnly: true, openWorld: true },
    },
    {
      operationId: "upsertMarketplacePauses",
      method: "PUT",
      path: PATH,
      summary:
        "Pause a store on a marketplace by hand, or lift such a pause, in one all-or-nothing call. A row is `{ operation: \"create\", description, start?, end }` (the store shows closed on that marketplace from `start`, default now, until `end`; other sales channels stay open) or `{ operation: \"remove\", id }` (an id from `listMarketplacePauses`). Every row is checked before anything is sent: an `end` not in the future or not after `start`, a repeated id, or the store's automatic pause (`AUTOMATIC_PAUSE`: read-only, managed by the store's own system) writes nothing. The marketplace refuses to remove a pause in about the first minute after it was created: that answers 409 `PAUSE_TOO_RECENT`; try again a minute later. `validateOnly: true` checks without sending.",
      tags: ["marketplace"],
      params,
      body: upsertMarketplacePausesBody,
      response: z.object({ data: z.object({ validateOnly: z.boolean(), rows: z.array(outcomeSchema) }) }),
      annotations: { readOnly: false, destructive: true, openWorld: true },
    },
  ] as const satisfies readonly WireMcpTool<z.ZodType>[];
}
