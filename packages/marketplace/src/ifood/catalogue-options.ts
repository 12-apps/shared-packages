import { stableUuid } from "../core/catalogue-ids";
import type { CatalogueItemOut, CatalogueOptionGroup, CatalogueSentOption, CatalogueStoredImage, CatalogueWarningCode } from "../core/catalogue-port";

/**
 * The option side of an iFood item (FUT-7395): the ids its groups, options and
 * option products take, the groups that go out, what the body carries for them,
 * and what the engine keeps of them (`sentOptions`). Pure: the photos are
 * uploaded by `./catalogue`, which hands them in.
 */

/** An option group's, an option's and an option product's ids, stable per publication (iFood adopts an existing option product by its external code). */
export const ifoodOptionGroupId = (ref: string, groupRef: string): string => stableUuid(`${ref}:group:${groupRef}`);
export const ifoodOptionId = (ref: string, groupRef: string, optionRef: string): string => stableUuid(`${ref}:option:${groupRef}:${optionRef}`);
export const ifoodOptionProductId = (ref: string, optionRef: string): string => stableUuid(`${ref}:option-product:${optionRef}`);

/**
 * The codes an option goes out with (FUT-7395). iFood keeps external codes per
 * merchant, and an option's ref is often a product the store also sells alone,
 * whose item already carries that product id as its code: the option's own
 * code (`-choice`) and its product's (`-option`) each take a namespace of
 * their own, apart from an item's `<product id>` and its product's
 * `<product id>-product`.
 */
export const ifoodOptionCode = (optionRef: string): string => `${optionRef}-choice`;
export const ifoodOptionProductCode = (optionRef: string): string => `${optionRef}-option`;

/** iFood's price object: a decimal of the currency's major unit. */
export const priceOf = (cents: number): { value: number } => ({ value: Math.round(cents) / 100 });

/** The photos the item's options go out with, by option ref, and the first thing the publish could not do about them. */
export interface OptionPhotos {
  images: Map<string, CatalogueStoredImage | null>;
  warning?: CatalogueWarningCode;
}

/** The groups that go out: those with at least one option. */
export const groupsOf = (item: CatalogueItemOut): readonly CatalogueOptionGroup[] =>
  (item.optionGroups ?? []).filter((group) => group.options.length > 0);

/** What this publish sent for each option, as the engine keeps it (`sentOptions`). */
export function sentOptionsOf(item: CatalogueItemOut, photos: OptionPhotos): Record<string, CatalogueSentOption> {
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

/** The option side of the `PUT /items` body: the item product's group list, the groups, the options and their products. */
export function optionsBody(item: CatalogueItemOut, optionImages: ReadonlyMap<string, string | null>) {
  const groups = groupsOf(item);
  const products = new Map<string, Record<string, unknown>>();
  const options = groups.flatMap((group) =>
    group.options.map((option, index) => {
      const productId = ifoodOptionProductId(item.ref, option.ref);
      const image = optionImages.get(option.ref) ?? null;
      products.set(option.ref, {
        id: productId,
        name: option.name,
        externalCode: ifoodOptionProductCode(option.ref),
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
        externalCode: ifoodOptionCode(option.ref),
        contextModifiers: [{ catalogContext: "DEFAULT", status, price, externalCode: ifoodOptionCode(option.ref) }],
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
