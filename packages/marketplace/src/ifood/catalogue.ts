import { answered, outboundResultOf, type MarketplaceHttpResponse, type OutboundResult } from "../core/adapter";
import { stableUuid } from "../core/catalogue-ids";
import type {
  CatalogueCallContext,
  CatalogueImage,
  CatalogueItemOut,
  CatalogueItemRef,
  CataloguePublishResult,
  CatalogueStoredImage,
  CatalogueWarningCode,
  PushCatalogue,
} from "../core/catalogue-port";
import { call, failureOf, ok, parse, type Failure } from "./catalogue-call";
import { categoryId, categoryMoved, categoryWentStale } from "./catalogue-category";
import { confirmWithdrawn } from "./catalogue-confirm";
import { categoryItems, deleteCategory } from "./category-removal";
import { categoryPositions, moveCategory, updateCategory } from "./category-update";
import { groupsOf, optionsBody, priceOf, sentOptionsOf, type OptionPhotos } from "./catalogue-options";
import { afterApplied, atSentState, partly, patchOnly, planOf, sendPatches, sentOptionsNow, type PatchCall } from "./catalogue-patch";

/**
 * The iFood adapter's CATALOGUE half: iFood's Catalog API v2.0, push (FUT-4768).
 *
 * Read 2026-11-13 from iFood's developer portal (the Catalog module's
 * Introduction, Fundamentals, Endpoints and Errors pages, and the rate-limit
 * page); the package README's "Catalogue publishing" table marks each fact
 * CONFIRMED with its URL or ESTIMATED. What is ESTIMATED here is said beside
 * it, and lives in this file only, so the homologation run corrects one file.
 *
 * One publish is, in order:
 * 1. the category, by name, in the merchant's DEFAULT catalog: `GET
 *    /catalogs` for its id (`./catalogs.ts`), then `GET
 *    /catalogs/{catalogId}/categories`, else `POST
 *    /catalogs/{catalogId}/categories` (`template: "DEFAULT"`). Categories
 *    live under a catalog: the merchant-level `/categories` route does not
 *    exist and answers 404 (CONFIRMED live against iFood's sandbox,
 *    2026-12-03, FUT-6146);
 * 2. the photo, when the item has one: the `imagePath` iFood already holds
 *    for the same photo URL, else `POST /image/upload` with a base64 data URL
 *    of the bytes the host's loader reads, which answers `imagePath`; then
 *    each option's photo the same way (FUT-7395);
 * 3. the item: `PUT /items` (merchant-level, like the photo and the status) with `item`, `products`, `optionGroups`,
 *    `options` — idempotent, it replaces the whole item, and the item appears
 *    at once (synchronous).
 *
 * Options (FUT-7395), CONFIRMED live against iFood's sandbox 2026-12-17/18: the
 * item's product lists its groups (`products[].optionGroups`, `{ id, min,
 * max, index }`); each group lists its options (`optionIds`); each option is
 * a price and a status over a PRODUCT of its own (name, photo), sent in the
 * same `products`. An option's `status` UNAVAILABLE is kept, and its
 * `contextModifiers` status must say the same (iFood otherwise keeps the
 * context AVAILABLE). iFood ADOPTS a product by `externalCode` across the whole
 * merchant: a PUT naming a new product id with a known external code answers
 * the old id. So an option's product has a namespace of its own
 * (`<option ref>-option`), never an item's (`<product id>-product`), and one
 * extra offered by many items is one product on iFood. The option's own code
 * is `<option ref>-choice`, never an item's bare product id: an extra is often
 * a product sold alone too, and iFood takes the clash without a word.
 *
 * iFood wants item and product ids the software generates, UUID v4 (any other
 * shape answers 404), so they are derived from the engine's publication
 * reference: a retried publish names the same item. The item's `externalCode`
 * is the host's product id (unique per merchant).
 *
 * A withdraw pauses the item, `PATCH /items/status` with `UNAVAILABLE`: the
 * Endpoints page lists no item delete, and a paused item is not shown in the
 * app (ESTIMATED that this is what "off" should mean; a re-publish puts it
 * back AVAILABLE with the same id). iFood answers 200 even for an id it does
 * not have, so the item is read back before the withdraw is done
 * (`./catalogue-confirm.ts`, FUT-8497).
 */

/** The item's and its product's ids, stable per publication. */
export const ifoodItemId = (ref: string): string => stableUuid(`${ref}:item`);
export const ifoodProductId = (ref: string): string => stableUuid(`${ref}:product`);

/** The photo the item goes out with, and what the publish could not do about it. */
interface PhotoOutcome {
  image: CatalogueStoredImage | null;
  warning?: CatalogueWarningCode;
}

/**
 * The photo for this publish, uploading only when it must:
 * - no `imageUrl`: no photo;
 * - the photo iFood already holds was made from this same URL: reuse it;
 * - else upload the bytes the host's loader reads; when it reads nothing,
 *   keep the photo iFood holds, if any (PUT replaces the whole item, so
 *   sending none would drop it);
 * - an upload iFood refuses (413 over 5 MB, another final 4xx) publishes
 *   without a photo and says why as a warning, rather than failing the item.
 */
async function photoFor(
  ctx: CatalogueCallContext,
  item: Pick<CatalogueItemOut, "imageUrl" | "storedImage">,
): Promise<PhotoOutcome | Failure> {
  const stored = item.storedImage;
  if (item.imageUrl === null) return { image: null };
  if (stored && stored.sourceUrl === item.imageUrl) return { image: stored };
  const bytes = await ctx.loadImage(item.imageUrl);
  return bytes ? upload(ctx, bytes, item.imageUrl) : { image: stored };
}

/**
 * Each option's photo, by the item's photo rules, one upload at a time: the
 * photo iFood holds for the option (`sentOptions`) while it was made from the
 * same URL, else an upload; a refused upload sends the option without a photo
 * and says why, a retry ends the publish.
 */
async function optionPhotosFor(ctx: CatalogueCallContext, item: CatalogueItemOut): Promise<OptionPhotos | Failure> {
  const images = new Map<string, CatalogueStoredImage | null>();
  let warning: CatalogueWarningCode | undefined;
  for (const option of groupsOf(item).flatMap((group) => group.options)) {
    if (images.has(option.ref)) continue;
    const sent = item.sentOptions?.[option.ref];
    const stored = sent?.imageRef && sent.imageSourceUrl ? { ref: sent.imageRef, sourceUrl: sent.imageSourceUrl } : null;
    const photo = await photoFor(ctx, { imageUrl: option.imageUrl, storedImage: stored });
    if ("kind" in photo) return photo;
    images.set(option.ref, photo.image);
    warning ??= photo.warning;
  }
  return warning ? { images, warning } : { images };
}

/** `POST /image/upload`: the new photo, a warning for a refused one, or the failure to retry. */
async function upload(ctx: CatalogueCallContext, bytes: CatalogueImage, sourceUrl: string): Promise<PhotoOutcome | Failure> {
  const uploaded = await call(ctx, "POST", "image/upload", { image: `data:${bytes.contentType};base64,${bytes.base64}` });
  if ("kind" in uploaded) return uploaded;
  if (!ok(uploaded)) {
    const failure = failureOf(uploaded);
    if (failure.kind === "retry") return failure;
    return { image: null, warning: uploaded.status === 413 ? "IMAGE_TOO_LARGE" : "IMAGE_REFUSED" };
  }
  const path = (parse(uploaded.body) as { imagePath?: unknown } | null)?.imagePath;
  if (typeof path !== "string") return { kind: "retry", reason: "iFood answered the upload without an imagePath" };
  return { image: { ref: path, sourceUrl } };
}

/** The `PUT /items` body for one item, with its option groups when it has any. */
export function ifoodItemBody(
  item: CatalogueItemOut,
  category: string,
  image: string | null,
  optionImages: ReadonlyMap<string, string | null> = new Map(),
): unknown {
  const itemId = ifoodItemId(item.ref);
  const productId = ifoodProductId(item.ref);
  const extra = optionsBody(item, optionImages);
  return {
    item: {
      id: itemId,
      type: "DEFAULT",
      categoryId: category,
      status: "AVAILABLE",
      price: priceOf(item.priceCents),
      externalCode: item.productId,
      // ESTIMATED: the guide's examples link item and product implicitly; the
      // field naming the product is not shown on the pages read.
      productId,
    },
    products: [
      {
        id: productId,
        name: item.name,
        description: item.description ?? "",
        externalCode: `${item.productId}-product`,
        // ESTIMATED field name: the Errors page names `imagePath` as what the upload returns and the item carries.
        ...(image === null ? {} : { imagePath: image }),
        ...(extra.productGroups.length === 0 ? {} : { optionGroups: extra.productGroups }),
      },
      ...extra.optionProducts,
    ],
    optionGroups: extra.optionGroups,
    options: extra.options,
  };
}

interface PutAnswer {
  response: MarketplaceHttpResponse;
  categoryId: string;
}

/** `PUT /items`, once more with the category found or created again when the stored one went stale. */
async function putItem(
  ctx: CatalogueCallContext,
  item: CatalogueItemOut,
  image: string | null,
  optionImages: ReadonlyMap<string, string | null>,
): Promise<PutAnswer | Failure> {
  const category = await categoryId(ctx, item);
  if ("kind" in category) return category;
  const put = await call(ctx, "PUT", "items", ifoodItemBody(item, category.id, image, optionImages));
  if ("kind" in put) return put;
  if (ok(put)) return { response: put, categoryId: category.id };
  const stale = await categoryWentStale(ctx, put, item.categoryName, category.id);
  if (stale === null) return { response: put, categoryId: category.id };
  await ctx.forgetCategory(item.categoryName, item.hostCategoryId, category.id);
  const again = await categoryId(ctx, item, stale.catalogId);
  // A find again that could not finish: a retry is worth taking; a refusal of
  // the category calls answers iFood's refusal of the item, in its own words.
  if ("kind" in again) return again.kind === "retry" ? again : { response: put, categoryId: category.id };
  const retried = await call(ctx, "PUT", "items", ifoodItemBody(item, again.id, image, optionImages));
  return "kind" in retried ? retried : { response: retried, categoryId: again.id };
}

type SendPlan = ReturnType<typeof planOf>;

/**
 * The plan, with a PATCH-only one sent whole first when the item's category
 * moved since it was last sent (FUT-7680, `categoryMoved`).
 */
async function sendPlanOf(ctx: CatalogueCallContext, item: CatalogueItemOut): Promise<SendPlan | Failure> {
  const plan = planOf(item);
  if (plan.kind !== "patch") return plan;
  const moved = await categoryMoved(ctx, item);
  if (typeof moved !== "boolean") return moved;
  return moved ? { kind: "wholeThenPatch", changes: plan.changes } : plan;
}

/**
 * A publish: the whole item, or only what changed since the last one
 * (FUT-7396, `./catalogue-patch.ts`). A PATCH-only publish touches no photo,
 * so it answers no `image` and the stored photo and its warning stay.
 */
async function publish(ctx: CatalogueCallContext, item: CatalogueItemOut): Promise<CataloguePublishResult> {
  const plan = await sendPlanOf(ctx, item);
  if (plan.kind === "retry" || plan.kind === "refused") return plan;
  if (plan.kind === "whole") return putWhole(ctx, item);
  const itemId = item.externalId ?? ifoodItemId(item.ref);
  const patch: PatchCall = (path, body) => call(ctx, "PATCH", path, body);
  if (plan.kind === "patch") return patchOnly(patch, item, itemId, plan.changes, failureOf);
  return putThenPatch(ctx, item, itemId, plan.changes, patch);
}

/** The whole item at what was last sent for prices and availability, then the PATCHes that move them to now. */
async function putThenPatch(
  ctx: CatalogueCallContext,
  item: CatalogueItemOut,
  itemId: string,
  changes: Parameters<typeof sendPatches>[3],
  patch: PatchCall,
): Promise<CataloguePublishResult> {
  const atSent = atSentState(item);
  const put = await putWhole(ctx, atSent);
  if (put.kind !== "published") return put;
  const sent = await sendPatches(patch, item, itemId, changes, item.live === false, failureOf);
  // The PUT landed (the item's words and photo, at the last-sent prices): it and the PATCHes before the failure stay sent.
  if (sent.failure) {
    const image = put.image === undefined ? {} : { image: put.image };
    const category = put.categoryId === undefined ? {} : { categoryId: put.categoryId };
    return partly(sent.failure, {
      externalId: put.externalId,
      ...image,
      ...category,
      ...afterApplied(atSent.priceCents, put.options, sent.applied),
    });
  }
  if (put.options === undefined) return put;
  // The PUT kept the last price and availability of each option; the PATCHes moved them to now.
  const now = sentOptionsNow(item);
  const options = Object.fromEntries(Object.entries(put.options).map(([ref, sent]) => [ref, { ...sent, ...pick(now[ref]) }]));
  return { ...put, options };
}

const pick = (option: { priceCents: number; available: boolean } | undefined) =>
  option ? { priceCents: option.priceCents, available: option.available } : {};

/** The whole item, `PUT /items`, with its photo and its options' photos. */
async function putWhole(ctx: CatalogueCallContext, item: CatalogueItemOut): Promise<CataloguePublishResult> {
  const photo = await photoFor(ctx, item);
  if ("kind" in photo) return photo;
  const optionPhotos = await optionPhotosFor(ctx, item);
  if ("kind" in optionPhotos) return optionPhotos;
  const optionImages = new Map([...optionPhotos.images].map(([ref, image]) => [ref, image?.ref ?? null]));
  const put = await putItem(ctx, item, photo.image?.ref ?? null, optionImages);
  if ("kind" in put) return put;
  if (!ok(put.response)) return failureOf(put.response);
  // iFood's orders carry the item's `externalCode` as the line's SKU (the order normalizer reads it).
  const published = {
    kind: "published" as const,
    externalId: ifoodItemId(item.ref),
    sku: item.productId,
    image: photo.image,
    categoryId: put.categoryId,
    // A host that states no option groups (one before FUT-7395) leaves the stored state as it is.
    ...(item.optionGroups === undefined ? {} : { options: sentOptionsOf(item, optionPhotos) }),
  };
  const warning = photo.warning ?? optionPhotos.warning;
  return warning ? { ...published, warning } : published;
}

async function withdraw(ctx: CatalogueCallContext, item: CatalogueItemRef): Promise<OutboundResult> {
  const itemId = item.externalId ?? ifoodItemId(item.ref);
  const patched = await call(ctx, "PATCH", "items/status", { itemId, status: "UNAVAILABLE" });
  if ("kind" in patched) return patched;
  // A 404 speaks of our id only, and a 200 of nothing: the menu itself says whether the product is off.
  const taken = patched.status === 404 ? { kind: "accepted" as const } : outboundResultOf(patched);
  return taken.kind === "accepted" ? confirmWithdrawn(ctx, item, itemId) : taken;
}

/** A call that never got an answer is a retry. */
async function publishedOrRetry(run: () => Promise<CataloguePublishResult>): Promise<CataloguePublishResult> {
  try {
    return await run();
  } catch (error) {
    return { kind: "retry", reason: error instanceof Error ? error.message : String(error) };
  }
}

/** iFood's catalogue capability. */
export const IFOOD_CATALOGUE: PushCatalogue = {
  mode: "push",
  publishItem: (ctx, item) => publishedOrRetry(() => publish(ctx, item)),
  withdrawItem: (ctx, item) => answered(() => withdraw(ctx, item)),
  updateCategory,
  categoryPositions,
  moveCategory,
  categoryItems,
  deleteCategory,
};
