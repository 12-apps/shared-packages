import { describe, expect, it } from "vitest";

import { ninetyNineFoodFetchOrder } from "../fetch-order";
import { NINETY_NINE_FOOD_ADAPTER_COPY_PT_BR } from "../pt-BR";
import { normalizeNinetyNineFoodEvent } from "../webhook";
import { BAD_SECRET, EXPIRED, NOT_AUTHORIZED, NOW, REFRESHED, answer, openPlatform, store, tokenAnswer } from "./open-platform";
import { ORDER_ID, orderAnswer, pickup, storeDelivery } from "./order-bodies";

/** `GET /v1/order/order/detail` as the store: what it asks, and what each answer means. */

const OPTIONS = NINETY_NINE_FOOD_ADAPTER_COPY_PT_BR;
const token = (name: string) => tokenAnswer(name, NOW + 3_600_000);

async function fetched(script: Parameters<typeof openPlatform>[0]) {
  const platform = openPlatform({ get: [token("t1")], refresh: [REFRESHED], ...script });
  const { at, flagged } = store(platform.http);
  const result = await ninetyNineFoodFetchOrder(at(0), { externalOrderId: ORDER_ID }, OPTIONS);
  return { result, platform, flagged };
}

describe("ninetyNineFoodFetchOrder", () => {
  it("[guard] asks for the order by its 19 digits, and reads it as orderNew's reader does", async () => {
    const { result, platform } = await fetched({ other: [orderAnswer(storeDelivery())] });
    const asked = platform.requests.at(-1);
    expect(asked?.method).toBe("GET");
    const url = new URL(asked?.url ?? "");
    expect(url.origin + url.pathname).toBe("https://openapi.99food.com/v1/order/order/detail");
    expect(Object.fromEntries(url.searchParams)).toEqual({ order_id: ORDER_ID, auth_token: "t1" });
    const event = normalizeNinetyNineFoodEvent({ type: "orderNew", app_shop_id: "shop-1", data: storeDelivery() }, OPTIONS);
    expect(result).toEqual({ kind: "order", order: event?.order });
    expect(event?.orderToFetch).toBeUndefined();
  });

  it("[guard] 12004, an order 99Food does not know, is final and does not blame the connection", async () => {
    const { result, flagged } = await fetched({ other: [answer(12004, "order not exist")] });
    expect(result).toEqual({ kind: "refused", status: 200, message: "99Food errno 12004: order not exist" });
    expect(flagged.times).toBe(0);
  });

  it("[guard] an answer that did not come, or that names another error, is tried again", async () => {
    for (const lost of [new Error("socket hang up"), { status: 502, body: "" }, { status: 200, body: "<html>" }, answer(10002, "system error")]) {
      expect((await fetched({ other: [lost] })).result.kind).toBe("retry");
    }
  });

  it("renews an expired token and asks again, and flags a store that took its authorization back", async () => {
    const renewed = await fetched({ get: [token("t1")], other: [EXPIRED, orderAnswer(pickup())] });
    // The store's second `get` waits for 99Food's 30 s: the job's next attempt reads the order.
    expect(renewed.result).toMatchObject({ kind: "retry" });
    expect(renewed.platform.paths()).toContain("refresh");
    const unlinked = await fetched({ other: [NOT_AUTHORIZED] });
    expect(unlinked.result).toMatchObject({ kind: "refused", own: true });
    expect(unlinked.flagged.times).toBe(1);
    expect((await fetched({ other: [BAD_SECRET] })).flagged.times).toBe(0);
  });

  it("[guard] refuses the answer about another order, whose id differs in the last digit", async () => {
    const { result } = await fetched({ other: [orderAnswer(storeDelivery({ order_id: "5764607801871631354" }))] });
    expect(result).toEqual({ kind: "refused", status: 200, message: `99Food answered order 5764607801871631354 for ${ORDER_ID}` });
  });

  it.each([
    [901, "the customer"],
    [903, "the customer"],
    [922, "the store"],
    [945, "the courier or the dispatch"],
    [961, "99Food's customer service"],
    [971, "99Food's risk control"],
    [981, "99Food's system"],
  ])("[guard] never ingests an order already cancelled (%i), and says by whom", async (status, who) => {
    const { result } = await fetched({ other: [orderAnswer(storeDelivery({ status }))] });
    expect(result).toEqual({ kind: "refused", status: 200, message: `99Food order cancelled by ${who} (status ${status})`, nothingLeft: true });
  });

  it("refuses an order with no items", async () => {
    expect((await fetched({ other: [orderAnswer(storeDelivery({ order_items: [] }))] })).result).toMatchObject({ kind: "refused", message: "99Food answered an order with no items" });
  });
});
