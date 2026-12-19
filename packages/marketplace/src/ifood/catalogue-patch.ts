import type { MarketplaceHttpResponse, OutboundResult } from "../core/adapter";
import { catalogueChanges, needsWholeItem, type CatalogueChange, type CatalogueSent } from "../core/catalogue-changes";
import type {
  CatalogueItemOut,
  CatalogueOptionGroup,
  CataloguePartialSend,
  CataloguePublishResult,
  CatalogueSentOption,
} from "../core/catalogue-port";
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
type PublishPlan =
  /** The whole item at its current state: a first publish, one from before FUT-7396, or nothing changed. */
  | { kind: "whole" }
  /** The whole item at what was last sent for prices and availability, then the PATCHes. */
  | { kind: "wholeThenPatch"; changes: readonly CatalogueChange[] }
  /** Only PATCHes: each price and availability of an item on sale there. */
  | { kind: "patch"; changes: readonly CatalogueChange[] };

/** Whether every option of the item was sent before, so its photo and state are known. */
const everyOptionSent = (item: CatalogueItemOut): boolean =>
  groupsOf(item).every((group) => group.options.every((option) => item.sentOptions?.[option.ref] !== undefined));

/** What the last publish sent, or null when it is not known well enough to send only a part (a first publish, one from before FUT-7396). */
function sentOf(item: CatalogueItemOut): CatalogueSent | null {
  const known = item.sentItem && item.externalId !== null && typeof item.sentPriceCents === "number";
  return known ? { priceCents: item.sentPriceCents as number, item: item.sentItem ?? null, options: item.sentOptions ?? null } : null;
}

/** How to send `item`, from what changed since its last successful publish. */
export function planOf(item: CatalogueItemOut): PublishPlan {
  const sent = sentOf(item);
  if (sent === null) return { kind: "whole" };
  const changes = catalogueChanges(sent, item);
  // Nothing changed: sent again whole, as before FUT-7396 (a "try again" re-sends what is there).
  if (changes.length === 0 && item.live !== false) return { kind: "whole" };
  // iFood answers 200 to a PATCH for an item it no longer has, so an item put
  // back on sale goes out whole first (one tidied away on the portal comes
  // back), then `items/status AVAILABLE` and the PATCHes.
  if (needsWholeItem(changes) || item.live === false) return { kind: "wholeThenPatch", changes };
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

/** How the PATCHes went: the failure that ended them (null when all landed) and the changes that landed before it. */
interface PatchesSent {
  failure: Failure | null;
  applied: CatalogueChange[];
}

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
): Promise<PatchesSent> {
  const calls = changes.flatMap((change) => {
    const call = patchOf(item, itemId, change);
    return call === null ? [] : [{ ...call, change }];
  });
  const all = back ? [{ path: "items/status", body: { itemId, status: "AVAILABLE" }, change: null }, ...calls] : calls;
  const applied: CatalogueChange[] = [];
  for (const { path, body, change } of all) {
    const answer = await patch(path, body);
    if ("kind" in answer) return { failure: answer, applied };
    if (!ok(answer)) return { failure: failed(answer), applied };
    if (change !== null) applied.push(change);
  }
  return { failure: null, applied };
}

/** One option's sent state once `change` landed on it. */
function optionAfter(option: CatalogueSentOption, change: CatalogueChange): CatalogueSentOption {
  if (change.kind === "optionPrice") return { ...option, priceCents: change.to };
  if (change.kind === "optionAvailable") return { ...option, available: change.to };
  return option;
}

/** The sent state after `applied` landed on top of `price` and `options`: what a publish failing part way stamps. */
export function afterApplied(
  price: number,
  options: Readonly<Record<string, CatalogueSentOption>> | undefined,
  applied: readonly CatalogueChange[],
): { sentPriceCents: number; options?: Record<string, CatalogueSentOption> } {
  const sentPriceCents = applied.reduce((cents, change) => (change.kind === "price" ? change.to : cents), price);
  if (options === undefined) return { sentPriceCents };
  const next = { ...options };
  for (const change of applied) {
    const option = "optionRef" in change ? next[change.optionRef] : undefined;
    if (option !== undefined && "optionRef" in change) next[change.optionRef] = optionAfter(option, change);
  }
  return { sentPriceCents, options: next };
}

/** A failure after part of the publish landed, with what landed (FUT-7396). */
export const partly = (failure: Failure, partial: CataloguePartialSend): CataloguePublishResult => ({ ...failure, partial });

/** A PATCH-only publish: what it sent, or its failure with what landed before it. */
export async function patchOnly(
  patch: PatchCall,
  item: CatalogueItemOut,
  itemId: string,
  changes: readonly CatalogueChange[],
  failed: (response: MarketplaceHttpResponse) => Failure,
): Promise<CataloguePublishResult> {
  const sent = await sendPatches(patch, item, itemId, changes, false, failed);
  const price = item.sentPriceCents ?? item.priceCents;
  if (sent.failure === null) return publishedPatched(item, itemId);
  if (sent.applied.length === 0) return sent.failure;
  return partly(sent.failure, { externalId: itemId, ...afterApplied(price, item.sentOptions ?? undefined, sent.applied) });
}

/** A PATCH-only publish that all landed: the options as they are now. */
function publishedPatched(item: CatalogueItemOut, itemId: string): CataloguePublishResult {
  const options = item.optionGroups === undefined ? {} : { options: sentOptionsNow(item) };
  return { kind: "published", externalId: itemId, sku: item.productId, ...options };
}
