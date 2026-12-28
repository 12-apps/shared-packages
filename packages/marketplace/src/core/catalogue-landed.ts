import type { OutboundResult } from "./adapter";
import type { CataloguePartialSend, CataloguePublishResult, CatalogueSentItem } from "./catalogue-port";

/** What a publish leaves on its publication row beyond its state, whole or in part (`./catalogue-job.ts`). */

/** The photo a publish held, or nothing when the publish touched no photo. */
function publishedImage(image: Extract<CataloguePublishResult, { kind: "published" }>["image"]): Record<string, unknown> {
  return image === undefined ? {} : { imageRef: image?.ref ?? null, imageSourceUrl: image?.sourceUrl ?? null };
}

/** What a successful publish leaves on the row beyond its state: the item's id, the photo held, what each option went out as, the warning. */
export function publishedExtras(result: CataloguePublishResult | OutboundResult): Record<string, unknown> {
  if (result.kind !== "published") return { warningCode: null };
  const image = publishedImage(result.image);
  const options = result.options === undefined ? {} : { sentOptions: result.options };
  // A publish that touched no photo (a price or availability change sent as a
  // partial update, FUT-7396) leaves what the last one said about the photos.
  const warning = result.image === undefined && result.warning === undefined ? {} : { warningCode: result.warning ?? null };
  return { externalId: result.externalId, ...warning, ...image, ...options };
}

/** What part of a failed publish landed (FUT-7396), kept as last sent with `publishedAt` now: the host reads that this send changed something. */
export function landedOf(partial: CataloguePartialSend | undefined, run: { sentItem?: CatalogueSentItem }, now: Date): Record<string, unknown> {
  if (partial === undefined) return {};
  const options = partial.options === undefined ? {} : { sentOptions: partial.options };
  const item = run.sentItem === undefined ? {} : { sentItem: run.sentItem };
  return { externalId: partial.externalId, sentPriceCents: partial.sentPriceCents, publishedAt: now, ...item, ...options, ...publishedImage(partial.image) };
}
