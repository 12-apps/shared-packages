import type { MarketplaceHttpResponse, OutboundResult } from "../core/adapter";
import { catalogueChanges, needsWholeItem, type CatalogueChange } from "../core/catalogue-changes";
import type { CatalogueItemOut, CatalogueOptionGroup, CatalogueSentOption } from "../core/catalogue-port";
import { groupsOf, ifoodOptionId, priceOf } from "./catalogue-options";

/**
 * What an iFood re-publish sends when the item was sent before (FUT-7396): a
 * price or an availability goes out as iFood's partial update, the rest as
 * the whole item (`PUT /items`).
 *
 * CONFIRMED live against iFood's API on the test merchant, 2026-12-18 (each
 * read back, then restored):
 * - `PATCH /items/price` `{ itemId, price: { value } }` answers 200;
 * - `PATCH /options/price` `{ optionId, price: { value } }` answers 200, empty body;
 * - `PATCH /options/status` `{ optionId, status: "AVAILABLE" | "UNAVAILABLE" }` answers 200;
 * - an id iFood does not have answers 200 too (no 404), and a read lags the
 *   write by a few seconds.
 *
 * When the item needs the whole send (a new name or photo, an option added…)
 * AND a price or availability changed, the PUT keeps what was last sent for
 * them and the PATCHes that follow move them (owner, 2026-12-18): each change
 * goes out as the call iFood names for it.
 */

type Failure = Exclude<OutboundResult, { kind: "accepted" }>;

/** One PATCH to the merchant's catalogue: the raw answer, or the failure that ends it. */
export type PatchCall = (path: string, body: unknown) => Promise<MarketplaceHttpResponse | Failure>;

/** How this publish goes out. */
export type PublishPlan =
  /** The whole item at its current state: a first publish, one from before FUT-7396, or nothing changed. */
  | { kind: "whole" }
  /** The whole item at what was last sent for prices and availability, then the PATCHes. */
  | { kind: "wholeThenPatch"; changes: readonly CatalogueChange[] }
  /** Only PATCHes: the item back on sale when it was withdrawn, then each price and availability. */
  | { kind: "patch"; changes: readonly CatalogueChange[] };

/** Whether every option of the item was sent before, so its photo and state are known. */
const everyOptionSent = (item: CatalogueItemOut): boolean =>
  groupsOf(item).every((group) => group.options.every((option) => item.sentOptions?.[option.ref] !== undefined));

/** How to send `item`, from what changed since its last successful publish. */
export function planOf(item: CatalogueItemOut): PublishPlan {
  if (!item.sentItem || item.externalId === null || item.sentPriceCents === undefined || item.sentPriceCents === null) {
    return { kind: "whole" };
  }
  const sent = { priceCents: item.sentPriceCents, item: item.sentItem, options: item.sentOptions ?? null };
  const changes = catalogueChanges(sent, item);
  // Nothing changed: sent again whole, as before FUT-7396 (a "try again" re-sends what is there).
  if (changes.length === 0 && item.live !== false) return { kind: "whole" };
  if (needsWholeItem(changes)) return { kind: "wholeThenPatch", changes };
  return everyOptionSent(item) ? { kind: "patch", changes } : { kind: "wholeThenPatch", changes };
}

/** The item as last sent for prices and availability: what the PUT before the PATCHes carries. */
export function atSentState(item: CatalogueItemOut): CatalogueItemOut {
  const sentOption = (ref: string): CatalogueSentOption | undefined => item.sentOptions?.[ref];
  const groups = item.optionGroups?.map(
    (group): CatalogueOptionGroup => ({
      ...group,
      options: group.options.map((option) => {
        const sent = sentOption(option.ref);
        return sent ? { ...option, priceCents: sent.priceCents, available: sent.available } : option;
      }),
    }),
  );
  return {
    ...item,
    priceCents: item.sentPriceCents ?? item.priceCents,
    ...(groups === undefined ? {} : { optionGroups: groups }),
  };
}

/** The group an option sits in on this item (its iFood option id is per group). */
function groupRefOf(item: CatalogueItemOut, optionRef: string): string | null {
  return groupsOf(item).find((group) => group.options.some((option) => option.ref === optionRef))?.ref ?? null;
}

/** The PATCH a change goes out as, or null for one the PUT carried. */
function patchOf(item: CatalogueItemOut, itemId: string, change: CatalogueChange): { path: string; body: unknown } | null {
  if (change.kind === "price") return { path: "items/price", body: { itemId, price: priceOf(change.to) } };
  if (change.kind !== "optionPrice" && change.kind !== "optionAvailable") return null;
  const groupRef = groupRefOf(item, change.optionRef);
  if (groupRef === null) return null;
  const optionId = ifoodOptionId(item.ref, groupRef, change.optionRef);
  if (change.kind === "optionPrice") return { path: "options/price", body: { optionId, price: priceOf(change.to) } };
  return { path: "options/status", body: { optionId, status: change.to ? "AVAILABLE" : "UNAVAILABLE" } };
}

const ok = (response: MarketplaceHttpResponse): boolean => response.status >= 200 && response.status < 300;

/**
 * Every PATCH the changes need, in order (the item's price first), one at a
 * time; `back` first puts a withdrawn item back on sale. The first answer that
 * is not a success ends it: `failed` makes it the publish's failure.
 */
export async function sendPatches(
  patch: PatchCall,
  item: CatalogueItemOut,
  itemId: string,
  changes: readonly CatalogueChange[],
  back: boolean,
  failed: (response: MarketplaceHttpResponse) => Failure,
): Promise<Failure | null> {
  const calls = changes.map((change) => patchOf(item, itemId, change)).filter((call) => call !== null);
  const all = back ? [{ path: "items/status", body: { itemId, status: "AVAILABLE" } }, ...calls] : calls;
  for (const { path, body } of all) {
    const answer = await patch(path, body);
    if ("kind" in answer) return answer;
    if (!ok(answer)) return failed(answer);
  }
  return null;
}

/** What each option is now, over what the last publish kept of its photo: the state a PATCH-only publish leaves. */
export function sentOptionsNow(item: CatalogueItemOut): Record<string, CatalogueSentOption> {
  const out: Record<string, CatalogueSentOption> = {};
  for (const option of groupsOf(item).flatMap((group) => group.options)) {
    const sent = item.sentOptions?.[option.ref];
    out[option.ref] = {
      imageRef: sent?.imageRef ?? null,
      imageSourceUrl: sent?.imageSourceUrl ?? null,
      priceCents: option.priceCents,
      available: option.available,
    };
  }
  return out;
}
