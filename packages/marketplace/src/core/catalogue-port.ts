import type { AdapterCallContext, OutboundResult } from "./adapter";
import type { CategoryUpdates } from "./category-sync-port";

/**
 * The catalogue half of the adapter port (FUT-4768): a store turns one of its
 * products ON or OFF per connected marketplace, with an optional price for
 * that marketplace, and the engine keeps the marketplace's catalogue in step.
 *
 * Marketplaces differ in exactly one way that shapes the engine: who moves the
 * menu.
 *
 * - **push** — the store's software writes each item to the marketplace's API
 *   (iFood's Catalog API v2.0). The adapter publishes and withdraws ONE item.
 * - **pull** — the marketplace reads the menu from the store's software (Open
 *   Delivery's `GET /v1/merchant`, which Keeta calls). The adapter turns
 *   the published items into the marketplace's menu document, which the HOST
 *   serves, and tells the marketplace the menu changed.
 *
 * A marketplace whose adapter states no `catalogue` cannot be published to,
 * and the host says so (`engine.catalogueMode(provider)` is null). Everything
 * else — the publication record and its states, the job, its retries, the
 * sweep, the price rule — is the engine's and does not change with the
 * marketplace.
 */

/**
 * What a catalogue read asks the host for beyond the product and its price
 * (FUT-7395). Only the publish job sets `optionGroups`: a publish's check and a
 * pulled menu leave it off, so a host skips the complement reads there.
 */
export interface CatalogueItemsOptions {
  /** Read each product's complement groups and their options too. */
  optionGroups?: boolean;
}

/** One product as it goes out to a marketplace. The host maps its product into this shape. */
export interface CatalogueItem {
  name: string;
  description: string | null;
  /**
   * An absolute https URL of the product's photo, or null. It must CHANGE when
   * the photo changes (a versioned URL: a content hash or an upload id in it):
   * a marketplace that holds an uploaded copy reuses it while the URL is the
   * same, so new bytes at an old URL are never sent.
   */
  imageUrl: string | null;
  /** The name of the host category the product sits in; the adapter finds or creates it. */
  categoryName: string;
  /**
   * OPTIONAL. The host's id for that category, or null for none (the host's
   * "uncategorised"). Stated, the marketplace id stored for the category is
   * keyed by it, so a category deleted and re-created under the same name is
   * found or created again rather than sent to the dead one's id (FUT-7680).
   * The host's table references its category with a foreign key ON DELETE
   * CASCADE. Absent: keyed by name, as before.
   */
  hostCategoryId?: string | null;
  /** The store's own price, in the smallest currency unit. */
  priceCents: number;
  /**
   * OPTIONAL. The groups of options a customer picks from with the item
   * (FUT-7395): paid extras, free choices. Absent or empty: a simple item. An
   * adapter whose marketplace takes no options ignores them.
   */
  optionGroups?: readonly CatalogueOptionGroup[];
}

/** A group of options offered with an item: the customer picks between `min` and `max` of them. */
export interface CatalogueOptionGroup {
  /** The host's stable id for the group, unique within the item. */
  ref: string;
  name: string;
  /** The fewest the customer must pick (0: optional). */
  min: number;
  /** The most the customer may pick; at least `min` and at least 1. */
  max: number;
  options: readonly CatalogueOption[];
}

/** One option of a group. */
export interface CatalogueOption {
  /**
   * The host's stable id for the option, unique within the item (it keys the
   * state the engine keeps per option). A marketplace's orders carry it back as
   * the option's external code.
   */
  ref: string;
  name: string;
  /** What the option adds to the item's price, in the smallest currency unit; 0 for a free choice. */
  priceCents: number;
  /** False sends the option out of sale (shown, not orderable) rather than leaving it out. */
  available: boolean;
  /** As the item's `imageUrl`: absolute, versioned, or null. */
  imageUrl: string | null;
}

/**
 * What the last successful publish sent for one option, kept on the
 * publication by option `ref` (`sentOptions`): the photo the marketplace holds
 * for it (reused while `imageSourceUrl` is the option's `imageUrl`), its
 * price, and whether it went out available.
 */
export interface CatalogueSentOption {
  imageRef: string | null;
  imageSourceUrl: string | null;
  priceCents: number;
  available: boolean;
}

/** The sent state of every option of an item, by option `ref`. */
export type CatalogueSentOptions = Readonly<Record<string, CatalogueSentOption>>;

/**
 * What the last successful publish sent for the item beyond its price and its
 * options' prices, availability and held photos (FUT-7396): what a marketplace
 * can only change by sending the whole item again. The engine keeps it on the
 * publication (`sentItem`) and compares the item with it, so a change of price
 * or availability alone goes out as the marketplace's cheaper partial update.
 * `imageUrl` is the URL the publish was made from, held or not.
 */
export interface CatalogueSentItem {
  name: string;
  description: string | null;
  categoryName: string;
  imageUrl: string | null;
  groups: readonly CatalogueSentGroup[];
  /**
   * OPTIONAL (FUT-7680). The marketplace's id of the category the item was
   * last sent into, as the adapter answered it. Absent before FUT-7680 or for
   * an adapter that does not say it. An adapter compares it with the id the
   * engine stores for the category now: another, and the item still sits in a
   * category the marketplace no longer has, so a partial update is not enough.
   */
  categoryId?: string;
}

/** A group as it was sent: its shape, and each option's name and photo URL. */
export interface CatalogueSentGroup {
  ref: string;
  name: string;
  min: number;
  max: number;
  options: readonly { ref: string; name: string; imageUrl: string | null }[];
}

/**
 * What the adapter is handed to publish: the host's item with `priceCents`
 * already the price for THIS marketplace (the connection's own price when the
 * store set one, else the store's), and the engine's stable reference.
 */
export interface CatalogueItemOut extends CatalogueItem {
  /**
   * The engine's stable id for this (connection, product) publication. The
   * same across retries and re-publishes, so an adapter that must invent the
   * marketplace's id (iFood wants a UUID it does not issue) derives it from
   * this and a lost answer never creates a second item.
   */
  ref: string;
  /** The host's product id: the item's external code on the marketplace. */
  productId: string;
  /** The marketplace's id from the last publish, or null before the first. */
  externalId: string | null;
  /**
   * The photo this marketplace already holds for the item, from an earlier
   * publish: the adapter's own reference (iFood's `imagePath`) and the
   * `imageUrl` it was made from. Reuse it while `sourceUrl` is still the
   * item's `imageUrl` rather than uploading again; null when none is held.
   */
  storedImage: CatalogueStoredImage | null;
  /**
   * OPTIONAL. What the last successful publish sent for each option, by
   * option `ref` (its photo is reused as `storedImage` is); absent or empty
   * before the first publish with options.
   */
  sentOptions?: CatalogueSentOptions;
  /**
   * OPTIONAL (FUT-7396). What the last successful publish sent for the item
   * (`CatalogueSentItem`), null before the first publish that kept it. With
   * `sentPriceCents` it is what `catalogueChanges` compares the item with: an
   * adapter whose marketplace takes a partial update sends only what changed.
   */
  sentItem?: CatalogueSentItem | null;
  /** OPTIONAL (FUT-7396). The price the last successful publish sent, null before the first. */
  sentPriceCents?: number | null;
  /**
   * OPTIONAL (FUT-7396). The item is in the marketplace's catalogue for sale
   * now: published, and not withdrawn since. False after a withdraw: a
   * re-publish makes it available again.
   */
  live?: boolean;
}

/** A photo a marketplace holds: the adapter's reference to it, and the URL it was made from. */
export interface CatalogueStoredImage {
  ref: string;
  sourceUrl: string;
}

/**
 * Something a publish that SUCCEEDED could not do, for the host to say:
 * the photo was too large for the marketplace, or it refused the photo.
 */
export type CatalogueWarningCode = "IMAGE_TOO_LARGE" | "IMAGE_REFUSED";

/**
 * What the adapter is handed to withdraw. `categoryId`: the marketplace's own
 * id of the category the item was last sent into, absent when no publish kept one.
 */
export type CatalogueItemRef = Pick<CatalogueItemOut, "ref" | "productId" | "externalId"> & { categoryId?: string };

/** An image's bytes, for a marketplace that takes an upload rather than a URL. */
export interface CatalogueImage {
  contentType: string;
  /** The file, base64-encoded, no data-URL prefix. */
  base64: string;
}

/** An outbound call's answer when it is not a success: refused (final) or retry. */
export type CatalogueFailure = Exclude<OutboundResult, { kind: "accepted" }>;

/** What one catalogue call is handed: the outbound context plus the store's merchant id and the image loader. */
export interface CatalogueCallContext extends AdapterCallContext {
  /** The connection's merchant id on the marketplace. */
  externalMerchantId: string;
  /** The host's image loader: the bytes behind an item's `imageUrl`, or null when it cannot load them. */
  loadImage(url: string): Promise<CatalogueImage | null>;
  /**
   * The category sync renames this connection's categories in place
   * (FUT-7684): a stored one may still have its old name on the marketplace,
   * so whether it is there is read by its id, never by its name.
   */
  categoriesRenamedInPlace?: boolean;
  /**
   * The marketplace's id for the host category `name`: the one the engine
   * stored for this connection, else `resolve()` (the adapter's find-or-create)
   * run by ONE publish at a time and stored. A second publish into a category
   * being created is answered `retry`, so a new category is created once.
   * `hostCategoryId` (the item's {@link CatalogueItem.hostCategoryId}) keys
   * the stored id by the host category itself rather than its name
   * (FUT-7680); absent, by name. `resolve` is handed the ids the connection's
   * other categories hold (FUT-7684; empty or absent where the category sync
   * does not rename): a find by name must not answer one of them.
   */
  category(
    name: string,
    resolve: (held?: ReadonlySet<string>) => Promise<{ id: string } | CatalogueFailure>,
    hostCategoryId?: string | null,
  ): Promise<{ id: string } | CatalogueFailure>;
  /**
   * Forget `staleId`, the id stored for the host category `name` (the
   * marketplace no longer has it: the store deleted it on the marketplace's
   * portal), so the next `category` finds or creates it again. An id another
   * publish stored, or is resolving, since is kept (FUT-7698). `staleId`
   * absent, whichever id is stored is forgotten; a claim never is.
   */
  forgetCategory(name: string, hostCategoryId?: string | null, staleId?: string): Promise<void>;
}

/** A publish's answer: the marketplace's id for the item, or the refusal and retry shapes of every outbound call. */
export type CataloguePublishResult =
  | {
      kind: "published";
      externalId: string;
      /**
       * OPTIONAL. The SKU this marketplace's orders will carry for the item,
       * when it is not the host's product id (the item's external code). The
       * engine maps it to the product, so its orders arrive mapped.
       */
      sku?: string;
      /**
       * OPTIONAL. The photo the marketplace now holds (stored for the next
       * publish to reuse), null when it holds none; absent leaves the stored
       * one, and with `warning` absent too, the stored warning (a publish that
       * touched no photo, FUT-7396).
       */
      image?: CatalogueStoredImage | null;
      /**
       * OPTIONAL. What was sent for each option, by option `ref` (stored as
       * the publication's `sentOptions`, replacing it); absent leaves the stored state.
       */
      options?: CatalogueSentOptions;
      /** OPTIONAL. What the publish could not do although it succeeded (the item's photo or an option's). */
      warning?: CatalogueWarningCode;
      /**
       * OPTIONAL (FUT-7680). The marketplace's id of the category the item was
       * sent into (kept as `sentItem.categoryId`); absent keeps the stored one
       * while the category's name is the same (a publish that sent no category).
       */
      categoryId?: string;
    }
  | (CatalogueFailure & {
      /**
       * OPTIONAL. What reached the marketplace before a later call of the
       * same publish failed (FUT-7396): the engine keeps it as what was last
       * sent, so the next diff lists only what is still missing and the host
       * can tell a send that changed something from one that changed nothing.
       */
      partial?: CataloguePartialSend;
    });

/** What part of a failed publish went through (FUT-7396): the same fields a `published` answer stamps. */
export interface CataloguePartialSend {
  externalId: string;
  /** The item's price the marketplace now has. */
  sentPriceCents: number;
  /** Absent: the options' stored state stays. */
  options?: CatalogueSentOptions;
  /** Absent: no photo was touched. */
  image?: CatalogueStoredImage | null;
  /** Absent: no category was sent (FUT-7680, as `published`'s). */
  categoryId?: string;
}

/** A marketplace the store's software writes to. */
export interface PushCatalogue extends CategoryUpdates {
  readonly mode: "push";
  /** Create or replace ONE item in the marketplace's catalogue, available for sale. Idempotent by `item.ref`. */
  publishItem(ctx: CatalogueCallContext, item: CatalogueItemOut): Promise<CataloguePublishResult>;
  /**
   * Take ONE item out of the marketplace's catalogue. An item already absent is
   * `accepted`. A marketplace that can say yes without doing it is read back,
   * and answers an `unconfirmed` retry until it shows the item off (FUT-8497).
   */
  withdrawItem(ctx: CatalogueCallContext, item: CatalogueItemRef): Promise<OutboundResult>;
}

/** One published item, as a pull marketplace's menu document lists it. */
export type CatalogueMenuEntry = CatalogueItemOut;

/** What the host states about the menu a pull marketplace reads: its words and money, never the engine's. */
export interface CatalogueMenuOptions {
  /** The menu's display name, in the store's language. */
  menuName: string;
  /** ISO 4217 code of the prices. */
  currency: string;
}

/** A marketplace that reads the menu from the store's software. */
export interface PullCatalogue {
  readonly mode: "pull";
  /**
   * The menu part of the document the marketplace pulls, built from every item
   * published to this connection. Pure and offline: the host serves it, merged
   * into whatever else that document carries (the store's own details).
   */
  menuDocument(input: {
    externalMerchantId: string;
    entries: readonly CatalogueMenuEntry[];
    options: CatalogueMenuOptions;
  }): unknown;
  /** Tell the marketplace the menu changed, so it pulls it again. */
  notifyMenuChanged(ctx: CatalogueCallContext): Promise<OutboundResult>;
}

/** The catalogue capability an adapter states, or leaves out. */
export type MarketplaceCatalogue = PushCatalogue | PullCatalogue;
