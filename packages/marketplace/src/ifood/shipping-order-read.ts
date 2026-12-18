import type { AdapterCallContext } from "../core/adapter";
import { firstString, pick } from "../core/payload-read";
import { ifoodReadOrderResource, type IfoodOrderReadFailure } from "./fetch-order";

/**
 * Shipping's order read (FUT-6962): `GET /order/v1.0/orders/{id}` for an order
 * iFood's Shipping made, read for the three parts that tell the host whether
 * the order is one it created: `additionalInfo.metadata` (where the create put
 * the host's per-call key, {@link IFOOD_SHIPPING_CALL_KEY_FIELD}),
 * `items[]` (`id`, `externalCode`) and `salesChannel` (`POS` for an order
 * created off the platform). Field names follow iFood's order-details guide
 * ("Detalhes do pedido": `additionalInfo.metadata`, "informações de interesse
 * próprio").
 *
 * Why it exists: iFood's Shipping create is not deduplicated by its
 * `Idempotency-Key` (measured on iFood's test merchant; its homologation guide
 * names the key for cancel and confirm only), and Shipping has no search or
 * list. A create whose answer was lost is therefore never sent again; the
 * order it may have made is found from the event naming an unknown order id,
 * read here, and matched on the key. A second order carrying the same key is a
 * duplicate the host cancels with `ifoodShippingCancellationReasons` and
 * `ifoodShippingCancel`.
 *
 * It is the ingest's read (`./fetch-order.ts`): the same authenticated GET,
 * a 401 answered once with a new token (a second one, a 403 or a refused
 * grant is our credentials refused, `own`), a 404 a retry (an order read
 * right after its event may not be served yet), a body that is not JSON a
 * retry, and an answer naming another order refused. Never throws.
 */

/** The `additionalInfo.metadata` entry the create writes the host's per-call key under. */
export const IFOOD_SHIPPING_CALL_KEY_FIELD = "callKey";

/** One line of the order as iFood serves it: only what matching needs. */
export interface IfoodShippingOrderDetailsItem {
  id: string | null;
  externalCode: string | null;
}

/** The parts of an iFood order that tell whose create made it. */
export interface IfoodShippingOrderDetails {
  /** The order's id, as asked. */
  id: string;
  /** `additionalInfo.metadata` exactly as iFood served it (any JSON value), or null when absent. Never interpreted. */
  metadata: unknown;
  /** The per-call key the create sent, read from `metadata` (an object, or a JSON string of one); null when it carries none. */
  callKey: string | null;
  items: IfoodShippingOrderDetailsItem[];
  /** `salesChannel` as iFood names it (`POS` off the platform), or null. */
  salesChannel: string | null;
  /**
   * `delivery.pickupCode`, the code the courier says at the counter (FUT-7398), or null while
   * iFood serves none. Never sent anywhere by the engine: the host keeps it to check the hand-over.
   */
  pickupCode: string | null;
}

export type IfoodShippingOrderDetailsResult = { kind: "order"; order: IfoodShippingOrderDetails } | IfoodOrderReadFailure;

/** `metadata` as an object: itself, or the object its JSON string holds. */
function metadataObject(metadata: unknown): unknown {
  if (typeof metadata !== "string") return metadata;
  try {
    return JSON.parse(metadata) as unknown;
  } catch {
    return null;
  }
}

function itemsOf(order: unknown): IfoodShippingOrderDetailsItem[] {
  const items = pick(order, "items");
  if (!Array.isArray(items)) return [];
  return items.map((item: unknown) => ({ id: firstString(item, [["id"]]), externalCode: firstString(item, [["externalCode"]]) }));
}

/** Read an order iFood's Shipping made, for matching it to the create that made it. */
export async function ifoodShippingOrderDetails(ctx: AdapterCallContext, orderId: string): Promise<IfoodShippingOrderDetailsResult> {
  const answer = await ifoodReadOrderResource(ctx, orderId);
  if (answer.kind !== "body") return answer;
  const metadata = pick(pick(answer.parsed, "additionalInfo"), "metadata") ?? null;
  return {
    kind: "order",
    order: {
      id: orderId,
      metadata,
      callKey: firstString(metadataObject(metadata), [[IFOOD_SHIPPING_CALL_KEY_FIELD]]),
      items: itemsOf(answer.parsed),
      salesChannel: firstString(answer.parsed, [["salesChannel"]]),
      pickupCode: firstString(answer.parsed, [["delivery", "pickupCode"]]),
    },
  };
}
