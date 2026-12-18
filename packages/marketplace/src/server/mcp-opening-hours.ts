import { z } from "zod";

import type { WireMcpTool } from "@12-apps/wiring";

/**
 * The store's week on each marketplace (FUT-7394): the recorded send state,
 * the live read-back, and the send again, authored once and reused as the
 * routes' validators. Every input is STRICT. The week itself is edited where
 * the store's hours are (the host's own hours save sends it); these tools
 * never take a week.
 */

const provider = z.string().regex(/^[A-Z][A-Z0-9_]*$/u);

/** Which marketplace's live week to read. */
export const readOpeningHoursQuery = z.strictObject({ provider });

/** Send the store's week again: to one marketplace, or every connected one. */
export const sendOpeningHoursBody = z.strictObject({ provider: provider.optional() });

const instant = z.string().nullable();

const viewSchema = z.object({
  provider: z.string(),
  state: z.enum(["SENDING", "SENT", "FAILED", "EMPTY"]),
  failureCode: z.enum(["NOT_CONNECTED", "REFUSED", "UNANSWERED", "WEEK_ALL_CLOSED"]).nullable(),
  failureDetail: z.string().nullable(),
  requestedAt: instant,
  sentAt: instant,
  failedAt: instant,
});

const shiftSchema = z.object({
  day: z.enum(["MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY", "SATURDAY", "SUNDAY"]),
  start: z.string(),
  minutes: z.number(),
});

const outcomeSchema = z.object({
  provider: z.string(),
  outcome: z.enum(["queued", "unsupported", "not-connected", "not-queued"]),
});

const PATH = "/admin/{tenantSlug}/marketplace/opening-hours";

/** The three opening-hours tools, over the tenant's path params. */
export function marketplaceOpeningHoursTools<P extends z.ZodType>(params: P) {
  return [
    {
      operationId: "listMarketplaceOpeningHours",
      method: "GET",
      path: PATH,
      summary:
        "List where the store's opening hours stand on each marketplace, as last recorded (no call goes out): `SENDING` (on its way), `SENT` (the marketplace took it, at `sentAt`), `FAILED` (`failureCode` `REFUSED` with the marketplace's words in `failureDetail`, `UNANSWERED`, `NOT_CONNECTED`, or `WEEK_ALL_CLOSED` when the week is closed every day and nothing was sent; the marketplace keeps its previous hours) or `EMPTY` (the store has no delivery hours, so nothing was sent). A marketplace never sent to is absent.",
      tags: ["marketplace"],
      params,
      response: z.object({ data: z.object({ marketplaces: z.array(viewSchema) }) }),
      annotations: { readOnly: true },
    },
    {
      operationId: "readMarketplaceOpeningHours",
      method: "GET",
      path: `${PATH}/live`,
      summary:
        "List, live, the weekly opening hours a marketplace holds for the store now, in one call: shifts of `{ day, start: \"HH:MM\", minutes }`, Monday first; a day with no shift is closed there. A send made in the last two minutes may not show yet. 409 when the marketplace cannot be read (`NOT_SUPPORTED`, `NOT_CONNECTED`), 502 when it refuses, 503 when it does not answer.",
      tags: ["marketplace"],
      params,
      query: readOpeningHoursQuery,
      response: z.object({ data: z.object({ provider: z.string(), shifts: z.array(shiftSchema), readAt: z.string() }) }),
      annotations: { readOnly: true, openWorld: true },
    },
    {
      operationId: "sendMarketplaceOpeningHours",
      method: "POST",
      path: PATH,
      summary:
        "Send the store's delivery hours again, in one call, to one marketplace (`provider`) or to every connected one (no body), e.g. after a failed send. Saving the store's hours already sends them; this only retries. Each marketplace answers `queued`, `unsupported`, `not-connected` or `not-queued`; follow the outcome with `listMarketplaceOpeningHours`.",
      tags: ["marketplace"],
      params,
      body: sendOpeningHoursBody,
      response: z.object({ data: z.object({ marketplaces: z.array(outcomeSchema) }) }),
      annotations: { readOnly: false, openWorld: true },
    },
  ] as const satisfies readonly WireMcpTool<z.ZodType>[];
}
