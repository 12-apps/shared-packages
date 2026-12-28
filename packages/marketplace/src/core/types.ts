import type { NormalizedDisputeEvent } from "./dispute-port";

/**
 * The canonical shape every marketplace adapter normalizes INTO.
 *
 * This type is the seam. The engine below it knows no marketplace by name: a
 * marketplace is an adapter registered with the engine (`./adapter`), and the
 * provider id is whatever that adapter says it is. A second marketplace is a
 * second adapter, never a second pipeline, a second acceptance clock or a
 * second idea of what an order is.
 *
 * Deliberately POORER than any marketplace's own payload. Everything a store
 * operates on is here; everything else stays in the inbox row's raw `payload`,
 * which is where a normalization bug is reconstructed from.
 */

/**
 * A marketplace's id, as its adapter declares it (`"IFOOD"`). Uppercase
 * letters, digits and underscores; the migration's CHECK holds the same shape.
 * A string rather than a closed union, because the set of marketplaces is the
 * set of registered adapters, and a union would make a new one a code change
 * in the engine.
 */
export type MarketplaceProvider = string;

/** The shape a provider id must have. Shared by the registry and the CHECK. */
export const PROVIDER_ID_PATTERN = /^[A-Z][A-Z0-9_]*$/u;

/** One line of an incoming order, before it is resolved against the catalog. */
export interface NormalizedOrderLine {
  /** The marketplace's own SKU — the key the SKU map is matched on. */
  externalSku: string;
  /** What the marketplace called it. Snapshotted, and the fallback line text. */
  name: string;
  quantity: number;
  /**
   * Unit price in the smallest currency unit AS THE MARKETPLACE STATES IT. A
   * marketplace's menu carries its own prices, and the buyer's receipt is the
   * marketplace's one: re-pricing from the host's catalog would produce a
   * total nobody was charged.
   */
  unitPriceCents: number;
  /** The buyer's note on this line, when they left one. */
  note: string | null;
  /**
   * OPTIONAL (FUT-5803). The options the buyer chose on this line (a
   * complemento: "borda recheada", "sem cebola"), each priced on its own. When
   * present, `unitPriceCents` is the item ALONE and the line costs
   * `unitPriceCents × quantity + Σ options[].totalCents`
   * ({@link normalizedLineTotalCents}). Absent: none is itemized. Open
   * Delivery and Rappi then fold the options' price into `unitPriceCents`;
   * iFood does not, so an iFood item that states `optionsPrice` but lists no
   * `options[]` is priced as the item alone. Never an empty array.
   */
  options?: NormalizedLineOption[];
}

/** One option on an order line, as the marketplace priced it (FUT-5803). */
export interface NormalizedLineOption {
  /** The marketplace's own code for the option, when it gives one. */
  externalCode: string | null;
  name: string;
  /** The group the marketplace shows it under ("Borda", "Adicionais"), when it says. */
  groupName: string | null;
  /** How many, for the WHOLE line (never per unit of it). */
  quantity: number;
  unitPriceCents: number;
  /**
   * Always exactly `unitPriceCents × quantity`. A stated price that does not
   * divide by its count arrives as two rows of the same option (the floor,
   * then one unit carrying the remainder), whose counts sum to the stated one.
   */
  totalCents: number;
}

/** What a line costs: the item times its quantity, plus each of its options. */
export function normalizedLineTotalCents(line: Pick<NormalizedOrderLine, "unitPriceCents" | "quantity" | "options">): number {
  return line.unitPriceCents * line.quantity + (line.options ?? []).reduce((sum, option) => sum + option.totalCents, 0);
}

/** The buyer, as much of them as the marketplace discloses. */
export interface NormalizedBuyer {
  /** The marketplace's own stable id for this customer, when it gives one. */
  externalId: string | null;
  name: string | null;
  phone: string | null;
  /**
   * OPTIONAL (FUT-5803). The buyer's tax id for the invoice (a CPF or a CNPJ),
   * digits only. Absent: the marketplace states none.
   */
  document?: string | null;
  /**
   * OPTIONAL (FUT-5803). The extension that reaches the buyer through the
   * marketplace's masked number in `phone` (iFood's `phone.localizer`). Absent: none.
   */
  phoneLocalizer?: string | null;
}

/** Where a delivery goes, as much of it as the marketplace states. */
export interface NormalizedAddress {
  street: string;
  number: string;
  neighborhood: string;
  complement: string | null;
  /** The sentence that finds the door. */
  reference: string | null;
  postalCode: string | null;
  city: string | null;
  state: string | null;
}

/**
 * How the order reaches the buyer: brought to the door (`DELIVERY`), collected
 * (`TAKEOUT`), eaten at the store (`DINE_IN`), or ordered from inside it, at a
 * table or a spot the buyer names (`INDOOR`, FUT-5803).
 */
export type MarketplaceOrderType = "DELIVERY" | "TAKEOUT" | "DINE_IN" | "INDOOR";

/** WHO carries a delivery: the merchant's own courier, or the marketplace's fleet. */
export type MarketplaceDeliveredBy = "MERCHANT" | "MARKETPLACE";

/** WHO pays for a discount: the store, the marketplace's own campaign, or someone else (a card issuer, a voucher). */
export type MarketplaceDiscountSponsor = "MERCHANT" | "MARKETPLACE" | "OTHER";

/** One discount on an order, as the part one sponsor pays. */
export interface NormalizedOrderDiscount {
  /** The discount's value in the smallest currency unit. */
  cents: number;
  sponsor: MarketplaceDiscountSponsor;
  /** What the marketplace called the campaign, when it says. */
  name?: string;
}

/**
 * How a buyer paid, as a closed set a host has words for. `OTHER`: stated,
 * and none of these (the marketplace's own word is in `statedMethod`).
 */
export type MarketplacePaymentMethod =
  | "CREDIT"
  | "DEBIT"
  | "MEAL_VOUCHER"
  | "FOOD_VOUCHER"
  | "PIX"
  | "CASH"
  | "DIGITAL_WALLET"
  | "OTHER";

/** One way the buyer pays an order (FUT-5803). */
export interface NormalizedPaymentMethod {
  method: MarketplacePaymentMethod;
  /** The marketplace's own word for the method, verbatim; null when it states none. */
  statedMethod: string | null;
  /**
   * True: already paid on the marketplace. False: to collect from the buyer at
   * the door or the counter. Null: unstated.
   */
  prepaid: boolean | null;
  /** What this method pays, in the smallest currency unit. */
  valueCents: number;
  /** The card's brand as the marketplace names it ("VISA"), when it does. */
  cardBrand: string | null;
  /** On cash: the note the buyer pays with, so the courier brings the change. Null: no change asked, or unstated. */
  changeForCents: number | null;
}

/** The order's payment, as the marketplace states it (FUT-5803). */
export interface NormalizedPayments {
  /** What the marketplace already collected. Null: unstated. */
  prepaidCents: number | null;
  /** What is still to collect from the buyer. Null: unstated. */
  pendingCents: number | null;
  methods: NormalizedPaymentMethod[];
}

/** A fee the marketplace charged the buyer besides delivery (FUT-5803), such as a small-order fee. */
export interface NormalizedOrderFee {
  /** The marketplace's own kind, verbatim (`SMALL_ORDER_FEE`). */
  kind: string;
  cents: number;
  /** What the marketplace called it, when it says. */
  name?: string;
}

/** An incoming marketplace order, normalized. */
export interface NormalizedMarketplaceOrder {
  provider: MarketplaceProvider;
  /** The marketplace's order id — THE idempotency key for the whole pipeline. */
  externalOrderId: string;
  /** The short code the courier and the buyer say out loud. */
  externalDisplayId: string | null;
  buyer: NormalizedBuyer;
  lines: NormalizedOrderLine[];
  /**
   * What the buyer paid, gross. NOT derived from the lines when the
   * marketplace states it: its total carries fees, promotions and rounding the
   * line sum does not, and the number that must match the receipt is this one.
   */
  totalCents: number;
  /** OPTIONAL (FUT-7710). What the marketplace gave back to the buyer since, beside the total and not taken off it. */
  refundedCents?: number | null;
  /** The marketplace's cut, when it states one. NULL is "did not say", not 0. */
  commissionCents: number | null;
  /** The marketplace's own promise to the buyer. */
  deliveryDueAt: Date | null;
  /** When the marketplace says the order was placed. */
  placedAt: Date;
  /** Null when the payload does not say. */
  orderType?: MarketplaceOrderType | null;
  /** Null on a take-out and when unstated. */
  deliveredBy?: MarketplaceDeliveredBy | null;
  /** Null on a take-out and when unstated. */
  deliveryAddress?: NormalizedAddress | null;
  /**
   * OPTIONAL. The delivery fee the buyer was charged, in the smallest currency
   * unit. 0 is a free delivery; null or absent is "did not say".
   */
  deliveryFeeCents?: number | null;
  /** OPTIONAL. The items' sum as the marketplace states it, before fees and discounts. Null or absent is "did not say". */
  subtotalCents?: number | null;
  /**
   * OPTIONAL. The discounts on the order, one entry per sponsor's share, so a
   * host can tell what the store gave from what the marketplace paid for.
   * Absent is "did not say"; an empty array is "no discount".
   */
  discounts?: NormalizedOrderDiscount[];
  /**
   * OPTIONAL. The merchant the order names, when its body says (Open
   * Delivery's `merchant.id`). A fetched order naming another merchant than
   * the connection's is refused.
   */
  externalMerchantId?: string | null;
  /**
   * OPTIONAL (FUT-5665). The code the marketplace's courier states at the
   * counter to collect the bag (iFood's `delivery.pickupCode`), for the host
   * to check locally at the hand-over. Null or absent: the marketplace asks
   * none for this order (the check is off for the store, or the store carries
   * the bag itself).
   */
  pickupCode?: string | null;
  /** OPTIONAL (FUT-7728). Whether the buyer asked for cutlery. Null or absent is "did not say", never a no. */
  needCutlery?: boolean | null;
  /** OPTIONAL (FUT-7728). The buyer's note on the whole order, for the kitchen; a line's own is `lines[].note`. Null or absent: none. */
  note?: string | null;
  /**
   * OPTIONAL (FUT-7728). This delivery's code on the marketplace's hand-over
   * page, typed by the store's own courier. Null or absent: none, show nothing.
   */
  locator?: string | null;
  /**
   * OPTIONAL (FUT-7728). The code the marketplace's own courier collects the
   * order by, where the store is not asked to check it (that one is
   * `pickupCode`). `display: false`: no screen, receipt or log shows it.
   */
  handoverCode?: { code: string; display: boolean } | null;
  /**
   * OPTIONAL (FUT-5803). How the buyer pays: each method, what is prepaid and
   * what is still to collect, and the change a cash buyer asks for. Absent:
   * the marketplace states none.
   */
  payments?: NormalizedPayments;
  /**
   * OPTIONAL (FUT-5803). The fees besides delivery, inside `totalCents`.
   * Absent is "did not say"; an empty array is "none".
   */
  additionalFees?: NormalizedOrderFee[];
  /**
   * OPTIONAL (FUT-6944). The marketplace serves this order, but it is no sale
   * made on it: an order placed off the platform (the integrator's own
   * delivery request, iFood's `salesChannel: POS`). The engine never ingests
   * it: its inbox row is IGNORED, with no pedido, no confirm and no
   * connection stamp. Absent: a sale.
   */
  offPlatform?: boolean;
}

/**
 * What an event says about the STORE's own cancellation request: `CONFIRMED`
 * when the marketplace cancelled the order (a pending request is answered),
 * `FAILED` when it refused the request.
 */
export type CancellationOutcome = "CONFIRMED" | "FAILED";

/**
 * A step of the order's life a marketplace announces about an order it
 * already has (FUT-4653): the courier left (`DISPATCHED`), the marketplace's
 * courier has the bag (`COLLECTED`, FUT-5665: for a fleet bag it is the same
 * hand-over as `DISPATCHED`) or the order is finished (`CONCLUDED`). An event
 * that names one moves nothing by itself; the engine asks the host to move the
 * order forward (`onLifecycle`).
 */
export type MarketplaceLifecycle = "DISPATCHED" | "COLLECTED" | "CONCLUDED";

/**
 * Where the marketplace's own courier is with a bag (FUT-5665), provider-
 * neutral: named (`ASSIGNED`), on the way to the store (`GOING_TO_ORIGIN`),
 * at the counter (`ARRIVED_AT_ORIGIN`), holding the bag (`COLLECTED`), or
 * bringing it back (`RETURNING_TO_ORIGIN`, then `RETURNED_TO_ORIGIN`).
 */
export type MarketplaceCourierStep =
  | "ASSIGNED"
  | "GOING_TO_ORIGIN"
  | "ARRIVED_AT_ORIGIN"
  | "COLLECTED"
  | "RETURNING_TO_ORIGIN"
  | "RETURNED_TO_ORIGIN";

/** What the courier rides, as a closed set the host has words for. `OTHER`: stated, and none of these. */
export type MarketplaceCourierVehicle = "MOTORCYCLE" | "BICYCLE" | "CAR" | "OTHER";

/** Who the marketplace sent, as much as it says. */
export interface MarketplaceCourier {
  name: string | null;
  /** An https URL of the courier's photo, or null (any other scheme is dropped). */
  photoUrl: string | null;
  vehicle: MarketplaceCourierVehicle | null;
}

/** One courier event, normalized (FUT-5665). */
export interface NormalizedCourierEvent {
  step: MarketplaceCourierStep;
  /** When the marketplace says it happened; null when it does not (the engine then hands the host its clock). */
  at: Date | null;
  /** Who is coming: on `ASSIGNED`, when the marketplace names them; null otherwise. */
  courier: MarketplaceCourier | null;
  /** The bag is coming back (`RETURNING`) or is back (`RETURNED`); null on every other step. */
  returning: "RETURNING" | "RETURNED" | null;
}

/** What an adapter makes of one inbound delivery. */
export interface NormalizedEvent {
  provider: MarketplaceProvider;
  /** The delivery's own id — the inbox dedup key, paired with the provider. */
  eventId: string;
  /** The provider's event type verbatim, kept for the inbox row and the log. */
  eventType: string;
  /** The merchant this event names, used to attribute it to a tenant. */
  externalMerchantId: string | null;
  externalOrderId: string | null;
  /**
   * The order this event carries, or null when the event is one the engine
   * understands and does not ingest. A null here is an IGNORED inbox row (or a
   * cancellation, below), never a failure.
   */
  order: NormalizedMarketplaceOrder | null;
  /** The marketplace has CANCELLED the order. */
  cancelled: boolean;
  /**
   * The answer to the store's own cancellation request, when this event is
   * one. A `cancelled: true` event reads as `CONFIRMED` when this is absent.
   */
  cancellationOutcome?: CancellationOutcome | null;
  /**
   * OPTIONAL. This event announces an order whose body the marketplace serves
   * separately (Open Delivery's `CREATED` carries only the order's id): the
   * engine fetches it through the adapter's `fetchOrder`, in the
   * `marketplace.fetch-order` job, never inside the request that delivered
   * the event. Ignored when `order` is present.
   */
  orderToFetch?: boolean;
  /** OPTIONAL (FUT-7710). An order given before is no longer the same: read again for a host that binds `onOrderChanged`. */
  orderChanged?: boolean;
  /**
   * OPTIONAL. The lifecycle step this event announces about an order the
   * engine already has. Absent or null: the event names none. An event that
   * names one carries no order body.
   */
  lifecycle?: MarketplaceLifecycle | null;
  /**
   * OPTIONAL (FUT-5665). Where the marketplace's courier is, when this event
   * says. A `COLLECTED` names the lifecycle too. Absent or null: the event
   * names no courier step.
   */
  courier?: NormalizedCourierEvent | null;
  /**
   * OPTIONAL (FUT-5653). The store accepted the order in the marketplace's own
   * app (iFood's `CFM`): an order still AWAITING here is accepted through the
   * host's admit, with no confirm sent back. Carries no order body.
   */
  marketplaceConfirmed?: boolean;
  /** The marketplace asked the customer's delivery code for the order (FUT-6167). */
  deliveryCodeRequested?: boolean;
  /**
   * OPTIONAL (FUT-6099). A dispute the marketplace opened or closed on this
   * order (iFood's HSD / HSS). Carries no order body, and never moves the
   * order or its acceptance.
   */
  dispute?: NormalizedDisputeEvent | null;
  /**
   * OPTIONAL (FUT-6431). An event of the marketplace's Shipping module (its
   * courier on a delivery the store asked for): offered to the host's
   * `shippingEvent` port before anything else. Absent: not one.
   */
  shipping?: boolean;
  /**
   * OPTIONAL (FUT-6944). The event itself says its order was placed off the
   * platform: an order it carries or announces is never ingested, and one it
   * only announces is never fetched. Absent: the event does not say.
   */
  offPlatform?: boolean;
}
