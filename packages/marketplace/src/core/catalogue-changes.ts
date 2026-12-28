import type { CatalogueItem, CataloguePublishResult, CatalogueSentItem, CatalogueSentOptions } from "./catalogue-port";

/**
 * What changed in an item since its last successful publish (FUT-7396): the
 * engine compares the host's item, at this marketplace's price, with what the
 * publication keeps of the last send (`sentPriceCents`, `sentItem`,
 * `sentOptions`). Pure: no read, no call.
 *
 * Two readers. The host lists the changes the store has not sent yet ("2
 * alterações não enviadas"); the adapter sends only what changed, a price or
 * an availability as the marketplace's partial update (iFood's PATCH) and the
 * rest as the whole item.
 */

/** One change, as vocabulary: the host words it, the adapter sends it. */
export type CatalogueChange =
  | { kind: "price"; from: number; to: number }
  | { kind: "name"; from: string; to: string }
  | { kind: "description"; from: string | null; to: string | null }
  /** `from` is "" when the marketplace never answered to a rename: what it has is not known (FUT-7684). */
  | { kind: "category"; from: string; to: string }
  | { kind: "photo"; from: string | null; to: string | null }
  | { kind: "optionPrice"; optionRef: string; optionName: string; from: number; to: number }
  | { kind: "optionAvailable"; optionRef: string; optionName: string; from: boolean; to: boolean }
  | { kind: "optionName"; optionRef: string; from: string; to: string }
  | { kind: "optionPhoto"; optionRef: string; optionName: string; from: string | null; to: string | null }
  | { kind: "optionAdded"; optionRef: string; optionName: string }
  | { kind: "optionRemoved"; optionRef: string; optionName: string }
  /** A group was added, removed, renamed, reordered or took new limits. */
  | { kind: "groups" };

export type CatalogueChangeKind = CatalogueChange["kind"];

/** What the last successful publish sent, as the publication keeps it. */
export interface CatalogueSent {
  priceCents: number | null;
  item: CatalogueSentItem | null;
  options: CatalogueSentOptions | null;
}

/** The changes a marketplace takes as a partial update; every other one needs the whole item sent again. */
const PARTIAL: ReadonlySet<CatalogueChangeKind> = new Set(["price", "optionPrice", "optionAvailable"]);

/** Whether these changes need the whole item sent again (a name, a photo, an option added…). */
export const needsWholeItem = (changes: readonly CatalogueChange[]): boolean =>
  changes.some((change) => !PARTIAL.has(change.kind));

/** What a publish keeps of the item beyond its prices and availability: its words, category, photo URL and groups. */
export function sentItemOf(item: CatalogueItem): CatalogueSentItem {
  return {
    name: item.name,
    description: item.description,
    categoryName: item.categoryName,
    imageUrl: item.imageUrl,
    groups: (item.optionGroups ?? [])
      .filter((group) => group.options.length > 0)
      .map((group) => ({
        ref: group.ref,
        name: group.name,
        min: group.min,
        max: group.max,
        options: group.options.map((option) => ({ ref: option.ref, name: option.name, imageUrl: option.imageUrl })),
      })),
  };
}

/**
 * What a publish keeps as sent, with the marketplace's id of the category the
 * item went into (FUT-7680): the one the adapter answered (a success, or the
 * part of a failed publish that landed), else the stored one while the
 * category's name is unchanged (a publish that sent no category).
 */
export function sentItemWithCategory(sent: CatalogueSentItem, result: CataloguePublishResult, before: CatalogueSentItem | null): CatalogueSentItem {
  const answered = result.kind === "published" ? result.categoryId : "partial" in result ? result.partial?.categoryId : undefined;
  const kept = before?.categoryName === sent.categoryName ? before.categoryId : undefined;
  const categoryId = answered ?? kept;
  return categoryId === undefined ? sent : { ...sent, categoryId };
}

function itemChanges(sent: CatalogueSentItem, item: CatalogueItem): CatalogueChange[] {
  const out: CatalogueChange[] = [];
  if (sent.name !== item.name) out.push({ kind: "name", from: sent.name, to: item.name });
  if (sent.description !== item.description) out.push({ kind: "description", from: sent.description, to: item.description });
  if (sent.categoryName !== item.categoryName) out.push({ kind: "category", from: sent.categoryName, to: item.categoryName });
  if (sent.imageUrl !== item.imageUrl) out.push({ kind: "photo", from: sent.imageUrl, to: item.imageUrl });
  return out;
}

const groupShape = (groups: CatalogueSentItem["groups"]): string =>
  JSON.stringify(groups.map((group) => [group.ref, group.name, group.min, group.max]));

/** Options added, removed, renamed or with a new photo, and whether a group itself changed. */
function shapeChanges(sent: CatalogueSentItem, current: CatalogueSentItem): CatalogueChange[] {
  const out: CatalogueChange[] = [];
  if (groupShape(sent.groups) !== groupShape(current.groups)) out.push({ kind: "groups" });
  const before = new Map(sent.groups.flatMap((group) => group.options.map((option) => [option.ref, option] as const)));
  const after = new Map(current.groups.flatMap((group) => group.options.map((option) => [option.ref, option] as const)));
  for (const [ref, option] of after) {
    const was = before.get(ref);
    if (!was) {
      out.push({ kind: "optionAdded", optionRef: ref, optionName: option.name });
      continue;
    }
    if (was.name !== option.name) out.push({ kind: "optionName", optionRef: ref, from: was.name, to: option.name });
    if (was.imageUrl !== option.imageUrl) {
      out.push({ kind: "optionPhoto", optionRef: ref, optionName: option.name, from: was.imageUrl, to: option.imageUrl });
    }
  }
  for (const [ref, option] of before) {
    if (!after.has(ref)) out.push({ kind: "optionRemoved", optionRef: ref, optionName: option.name });
  }
  return out;
}

/** Each option's price and availability against what was sent for it; an option never sent is not compared. */
function optionStateChanges(sent: CatalogueSentOptions, item: CatalogueItem): CatalogueChange[] {
  const out: CatalogueChange[] = [];
  const options = (item.optionGroups ?? []).flatMap((group) => group.options);
  for (const option of options) {
    const was = sent[option.ref];
    if (!was) continue;
    if (was.priceCents !== option.priceCents) {
      out.push({ kind: "optionPrice", optionRef: option.ref, optionName: option.name, from: was.priceCents, to: option.priceCents });
    }
    if (was.available !== option.available) {
      out.push({ kind: "optionAvailable", optionRef: option.ref, optionName: option.name, from: was.available, to: option.available });
    }
  }
  return out;
}

/**
 * What changed since the last successful publish, `item` at this
 * marketplace's price. Only what the publication kept is compared: before the
 * first publish that kept `sentItem` (FUT-7396) the words, photo and option
 * shapes are not, and the price and option states only once they were sent.
 * Options are compared only when `item` carries its groups.
 */
export function catalogueChanges(sent: CatalogueSent, item: CatalogueItem): CatalogueChange[] {
  const out: CatalogueChange[] = [];
  if (sent.priceCents !== null && sent.priceCents !== item.priceCents) {
    out.push({ kind: "price", from: sent.priceCents, to: item.priceCents });
  }
  if (sent.item) out.push(...itemChanges(sent.item, item));
  if (item.optionGroups === undefined) return out;
  if (sent.item) out.push(...shapeChanges(sent.item, sentItemOf(item)));
  if (sent.options) out.push(...optionStateChanges(sent.options, item));
  return out;
}
