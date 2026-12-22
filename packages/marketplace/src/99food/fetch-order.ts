import type { AdapterCallContext, FetchOrderResult } from "../core/adapter";
import { firstString, pick } from "../core/payload-read";
import { everyItemRefunded, normalizeNinetyNineFoodOrder, type NinetyNineFoodOrderOptions } from "./normalize";
import { codeAt } from "./order-read";
import { ninetyNineFoodStoreCall } from "./token";

/**
 * The 99Food adapter's order read (FUT-7707): `GET /v1/order/order/detail`,
 * as the store (`./token.ts` renews its token and judges its authorization).
 * The answer's `data` is read by the reader `orderNew` uses.
 */

/** No such order for this store: asking again answers the same. */
const ORDER_NOT_FOUND = 12004;

/** Who ended an order, by its cancelled `status`. */
const CANCELLED_BY: readonly [from: number, to: number, who: string][] = [
  [901, 903, "the customer"],
  [921, 923, "the store"],
  [941, 946, "the courier or the dispatch"],
  [961, 961, "99Food's customer service"],
  [971, 971, "99Food's risk control"],
  [981, 981, "99Food's system"],
];

/** Why the order in `data` is not one to ingest: it is already cancelled, and by whom. Null while it is not. */
export function cancellationOf(data: unknown): string | null {
  const status = codeAt(pick(data, "order_info"), "status");
  const cancelled = CANCELLED_BY.find(([from, to]) => status !== null && status >= from && status <= to);
  return cancelled ? `99Food order cancelled by ${cancelled[2]} (status ${status})` : null;
}

const refused = (message: string): FetchOrderResult => ({ kind: "refused", status: 200, message });

/** A refusal of an order that is over: cancelled, or with every item refunded. */
const nothingLeft = (message: string): FetchOrderResult => ({ kind: "refused", status: 200, message, nothingLeft: true });

/** The order in an answer's `data`, or why it is not one to ingest. */
function orderOf(data: unknown, externalOrderId: string, options: NinetyNineFoodOrderOptions): FetchOrderResult {
  const named = firstString(data, [["order_id"], ["order_info", "order_id"]]);
  if (named !== externalOrderId) return refused(`99Food answered order ${named ?? "with no id"} for ${externalOrderId}`);
  const cancelled = cancellationOf(data);
  if (cancelled) return nothingLeft(cancelled);
  if (everyItemRefunded(data)) return nothingLeft("99Food refunded every item of the order");
  const order = normalizeNinetyNineFoodOrder(data, options);
  return order ? { kind: "order", order } : refused("99Food answered an order with no items");
}

/** Read one order. Never throws: an answer that did not come, or that another try may change, is a retry. */
export async function ninetyNineFoodFetchOrder(
  ctx: AdapterCallContext,
  ref: { externalOrderId: string },
  options: NinetyNineFoodOrderOptions,
): Promise<FetchOrderResult> {
  const answer = await ninetyNineFoodStoreCall(ctx, {
    method: "GET",
    path: "/v1/order/order/detail",
    fields: { order_id: ref.externalOrderId },
  });
  if (answer.kind === "ok") return orderOf(answer.data, ref.externalOrderId, options);
  if (answer.kind === "accepted") return { kind: "retry", reason: "99Food answered without an order" };
  if (answer.kind !== "errno") return answer;
  const said = `99Food errno ${answer.errno}: ${answer.message}`;
  return answer.errno === ORDER_NOT_FOUND ? refused(said) : { kind: "retry", reason: said };
}
