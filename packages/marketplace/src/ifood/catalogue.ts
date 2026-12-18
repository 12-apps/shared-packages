import {
  answered,
  outboundResultOf,
  type MarketplaceHttpResponse,
  type OutboundResult,
} from "../core/adapter";
import { stableUuid } from "../core/catalogue-ids";
import type {
  CatalogueCallContext,
  CatalogueImage,
  CatalogueItemOut,
  CatalogueItemRef,
  CatalogueOptionGroup,
  CataloguePublishResult,
  CatalogueSentOption,
  CatalogueStoredImage,
  CatalogueWarningCode,
  PushCatalogue,
} from "../core/catalogue-port";
import { categoriesPath, defaultCatalogIdIn } from "./catalogs";
import { IFOOD_API, bearer, ifoodTokenKey } from "./outbound";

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
 * extra offered by many items is one product on iFood.
 *
 * iFood wants item and product ids the software generates, UUID v4 (any other
 * shape answers 404), so they are derived from the engine's publication
 * reference: a retried publish names the same item. The item's `externalCode`
 * is the host's product id (unique per merchant).
 *
 * A withdraw pauses the item, `PATCH /items/status` with `UNAVAILABLE`: the
 * Endpoints page lists no item delete, and a paused item is not shown in the
 * app (ESTIMATED that this is what "off" should mean; a re-publish puts it
 * back AVAILABLE with the same id).
 */

const catalogUrl = (merchantId: string, path: string): string =>
  `${IFOOD_API}/catalog/v2.0/merchants/${encodeURIComponent(merchantId)}/${path}`;

/** The item's and its product's ids, stable per publication. */
export const ifoodItemId = (ref: string): string => stableUuid(`${ref}:item`);
export const ifoodProductId = (ref: string): string => stableUuid(`${ref}:product`);
/** An option group's, an option's and an option product's ids, stable per publication (iFood adopts an existing option product by its external code). */
export const ifoodOptionGroupId = (ref: string, groupRef: string): string => stableUuid(`${ref}:group:${groupRef}`);
export const ifoodOptionId = (ref: string, groupRef: string, optionRef: string): string => stableUuid(`${ref}:option:${groupRef}:${optionRef}`);
export const ifoodOptionProductId = (ref: string, optionRef: string): string => stableUuid(`${ref}:option-product:${optionRef}`);

type Failure = Exclude<OutboundResult, { kind: "accepted" }>;

/** iFood's price object: a decimal of the currency's major unit. */
const priceOf = (cents: number): { value: number } => ({ value: Math.round(cents) / 100 });

/** One authenticated call to the catalogue: the raw answer, or the failure that ends it. */
async function call(
  ctx: CatalogueCallContext,
  method: "GET" | "POST" | "PUT" | "PATCH",
  path: string,
  body?: unknown,
): Promise<MarketplaceHttpResponse | Failure> {
  const auth = await bearer(ctx);
  if (!("token" in auth)) return auth.kind === "accepted" ? { kind: "retry", reason: "unexpected token answer" } : auth;
  const response = await ctx.http({
    method,
    url: catalogUrl(ctx.externalMerchantId, path),
    headers: {
      Authorization: `Bearer ${auth.token}`,
      ...(body === undefined ? {} : { "Content-Type": "application/json" }),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  if (response.status !== 401) return response;
  ctx.tokens.delete(ifoodTokenKey(ctx));
  return { kind: "retry", reason: "iFood refused the token" };
}

/** A non-2xx answer as the failure it is (never `accepted`). */
function failureOf(response: MarketplaceHttpResponse): Failure {
  const result = outboundResultOf(response);
  return result.kind === "accepted" ? { kind: "retry", reason: "unexpected answer" } : result;
}

const ok = (response: MarketplaceHttpResponse): boolean => response.status >= 200 && response.status < 300;

function parse(body: string): unknown {
  try {
    return JSON.parse(body) as unknown;
  } catch {
    return null;
  }
}

/** The id of the category named `name`, from a category list. ESTIMATED: the list answers an array of `{ id, name }`. */
function categoryIdIn(body: string, name: string): string | null {
  const parsed = parse(body);
  if (!Array.isArray(parsed)) return null;
  const wanted = name.trim().toLowerCase();
  const found = parsed.find(
    (entry: unknown) =>
      typeof entry === "object" && entry !== null && String((entry as { name?: unknown }).name ?? "").trim().toLowerCase() === wanted,
  ) as { id?: unknown } | undefined;
  return typeof found?.id === "string" ? found.id : null;
}

/** The merchant's DEFAULT catalog id, or the failure that ends the publish. */
async function catalogOf(ctx: CatalogueCallContext): Promise<{ catalogId: string } | Failure> {
  const listed = await call(ctx, "GET", "catalogs");
  if ("kind" in listed) return listed;
  if (!ok(listed)) return failureOf(listed);
  const catalogId = defaultCatalogIdIn(listed.body);
  return catalogId === null
    ? { kind: "refused", status: listed.status, message: `no DEFAULT catalog: ${listed.body.slice(0, 200)}` }
    : { catalogId };
}

/** The category named `name` in the catalog, or null; the failure that ended the read otherwise. */
async function findCategoryIn(ctx: CatalogueCallContext, catalogId: string, name: string): Promise<{ id: string | null } | Failure> {
  const listed = await call(ctx, "GET", categoriesPath(catalogId));
  if ("kind" in listed) return listed;
  if (!ok(listed)) return failureOf(listed);
  return { id: categoryIdIn(listed.body, name) };
}

/**
 * Find the category by name, else create it, then read the list again and
 * adopt the first of that name: a POST whose answer was lost and was retried
 * is found rather than created twice. The engine runs this once per
 * (connection, name) at a time and stores the id (`ctx.category`). A
 * `catalogId` this publish already read is reused rather than read again.
 */
async function findOrCreateCategory(ctx: CatalogueCallContext, name: string, catalogId?: string): Promise<{ id: string } | Failure> {
  const catalog = catalogId === undefined ? await catalogOf(ctx) : { catalogId };
  if ("kind" in catalog) return catalog;
  const found = await findCategoryIn(ctx, catalog.catalogId, name);
  if ("kind" in found) return found;
  return found.id ? { id: found.id } : createCategoryIn(ctx, catalog.catalogId, name);
}

/** Create the category in the catalog, then adopt the first of that name the list answers. */
async function createCategoryIn(ctx: CatalogueCallContext, catalogId: string, name: string): Promise<{ id: string } | Failure> {
  const created = await call(ctx, "POST", categoriesPath(catalogId), { name, status: "AVAILABLE", template: "DEFAULT" });
  if ("kind" in created) return created;
  if (!ok(created)) return failureOf(created);
  const id = (parse(created.body) as { id?: unknown } | null)?.id;
  if (typeof id !== "string") return { kind: "retry", reason: "iFood created the category without an id" };
  // ESTIMATED: the list answers categories in creation order, so the first match is the oldest.
  const again = await findCategoryIn(ctx, catalogId, name);
  return "id" in again && again.id ? { id: again.id } : { id };
}

const categoryId = (ctx: CatalogueCallContext, name: string, catalogId?: string): Promise<{ id: string } | Failure> =>
  ctx.category(name, () => findOrCreateCategory(ctx, name, catalogId));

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

/** The photos the item's options go out with, by option ref, and the first thing the publish could not do about them. */
interface OptionPhotos {
  images: Map<string, CatalogueStoredImage | null>;
  warning?: CatalogueWarningCode;
}

/** The groups that go out: those with at least one option. */
const groupsOf = (item: CatalogueItemOut): readonly CatalogueOptionGroup[] =>
  (item.optionGroups ?? []).filter((group) => group.options.length > 0);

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

/** What this publish sent for each option, as the engine keeps it (`sentOptions`). */
function sentOptionsOf(item: CatalogueItemOut, photos: OptionPhotos): Record<string, CatalogueSentOption> {
  const sent: Record<string, CatalogueSentOption> = {};
  for (const option of groupsOf(item).flatMap((group) => group.options)) {
    const image = photos.images.get(option.ref) ?? null;
    sent[option.ref] = {
      imageRef: image?.ref ?? null,
      imageSourceUrl: image?.sourceUrl ?? null,
      priceCents: option.priceCents,
      available: option.available,
    };
  }
  return sent;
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

/** The option side of the `PUT /items` body: the item product's group list, the groups, the options and their products. */
function optionsBody(item: CatalogueItemOut, optionImages: ReadonlyMap<string, string | null>) {
  const groups = groupsOf(item);
  const products = new Map<string, Record<string, unknown>>();
  const options = groups.flatMap((group) =>
    group.options.map((option, index) => {
      const productId = ifoodOptionProductId(item.ref, option.ref);
      const image = optionImages.get(option.ref) ?? null;
      products.set(option.ref, {
        id: productId,
        name: option.name,
        externalCode: `${option.ref}-option`,
        ...(image === null ? {} : { imagePath: image }),
      });
      const status = option.available ? "AVAILABLE" : "UNAVAILABLE";
      const price = priceOf(option.priceCents);
      return {
        id: ifoodOptionId(item.ref, group.ref, option.ref),
        status,
        index,
        productId,
        price,
        externalCode: option.ref,
        contextModifiers: [{ catalogContext: "DEFAULT", status, price, externalCode: option.ref }],
      };
    }),
  );
  return {
    productGroups: groups.map((group, index) => ({
      id: ifoodOptionGroupId(item.ref, group.ref),
      min: Math.max(0, group.min),
      max: Math.max(group.min, group.max, 1),
      index,
    })),
    optionGroups: groups.map((group, index) => ({
      id: ifoodOptionGroupId(item.ref, group.ref),
      name: group.name,
      status: "AVAILABLE",
      index,
      externalCode: group.ref,
      optionGroupType: "DEFAULT",
      optionIds: group.options.map((option) => ifoodOptionId(item.ref, group.ref, option.ref)),
    })),
    options,
    optionProducts: [...products.values()],
  };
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

/**
 * Whether a refused PUT was refused because the stored category is gone (the
 * store deleted it on iFood's portal): iFood's 400 and 404 do not say which id
 * was unknown, so the list is read again, and a category of that name with
 * another id, or none at all, means the stored one is stale. Answers the
 * catalog it read when it is, so the find again reads no second `/catalogs`
 * (FUT-6257); null otherwise. ESTIMATED that a deleted category answers 400 or 404.
 */
async function categoryWentStale(
  ctx: CatalogueCallContext,
  put: MarketplaceHttpResponse,
  name: string,
  used: string,
): Promise<{ catalogId: string } | null> {
  if (put.status !== 400 && put.status !== 404) return null;
  const catalog = await catalogOf(ctx);
  if ("kind" in catalog) return null;
  const found = await findCategoryIn(ctx, catalog.catalogId, name);
  return !("kind" in found) && found.id !== used ? catalog : null;
}

/** `PUT /items`, once more with the category found or created again when the stored one went stale. */
async function putItem(
  ctx: CatalogueCallContext,
  item: CatalogueItemOut,
  image: string | null,
  optionImages: ReadonlyMap<string, string | null>,
): Promise<MarketplaceHttpResponse | Failure> {
  const category = await categoryId(ctx, item.categoryName);
  if ("kind" in category) return category;
  const put = await call(ctx, "PUT", "items", ifoodItemBody(item, category.id, image, optionImages));
  if ("kind" in put || ok(put)) return put;
  const stale = await categoryWentStale(ctx, put, item.categoryName, category.id);
  if (stale === null) return put;
  await ctx.forgetCategory(item.categoryName);
  const again = await categoryId(ctx, item.categoryName, stale.catalogId);
  if ("kind" in again) return again;
  return call(ctx, "PUT", "items", ifoodItemBody(item, again.id, image, optionImages));
}

async function publish(ctx: CatalogueCallContext, item: CatalogueItemOut): Promise<CataloguePublishResult> {
  const photo = await photoFor(ctx, item);
  if ("kind" in photo) return photo;
  const optionPhotos = await optionPhotosFor(ctx, item);
  if ("kind" in optionPhotos) return optionPhotos;
  const optionImages = new Map([...optionPhotos.images].map(([ref, image]) => [ref, image?.ref ?? null]));
  const put = await putItem(ctx, item, photo.image?.ref ?? null, optionImages);
  if ("kind" in put) return put;
  if (!ok(put)) return failureOf(put);
  // iFood's orders carry the item's `externalCode` as the line's SKU (the order normalizer reads it).
  const published = {
    kind: "published" as const,
    externalId: ifoodItemId(item.ref),
    sku: item.productId,
    image: photo.image,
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
  // ESTIMATED: a 404 means iFood does not have the item, so it is already out
  // of its catalogue (the Errors page says 404 is "the resource does not exist").
  if (patched.status === 404) return { kind: "accepted" };
  return outboundResultOf(patched);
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
};
