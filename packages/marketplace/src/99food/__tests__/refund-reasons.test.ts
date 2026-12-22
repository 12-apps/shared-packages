import { describe, expect, it } from "vitest";

import { NINETY_NINE_FOOD_ADAPTER_COPY_EN_US } from "../en-US";
import { NINETY_NINE_FOOD_ADAPTER_COPY_PT_BR } from "../pt-BR";
import { ninetyNineFoodRefundRequest } from "../refund-requests";
import { REFUND_ID, REFUND_PATH, REFUND_REASONS, answered, reasonList, refundOf, refundRequested } from "./refund-requests";

/**
 * The reasons a refund may be refused for (FUT-7711), past the contract's rows
 * (`refund-request.test.ts`): what the store reads and what goes back to
 * 99Food are two texts.
 */

const packs = [
  ["pt-BR", NINETY_NINE_FOOD_ADAPTER_COPY_PT_BR],
  ["en-US", NINETY_NINE_FOOD_ADAPTER_COPY_EN_US],
] as const;

describe("the reasons of a refund request", () => {
  it.each(packs)("the %s pack words each documented reason, in the order 99Food lists them", (_name, copy) => {
    const labels = new Map(Object.entries(copy.refundReasonLabels));
    const request = ninetyNineFoodRefundRequest({ apply_id: REFUND_ID, base_reason_list: reasonList() }, copy);
    expect(request?.rejectReasons).toEqual(
      REFUND_REASONS.map(([code, text]) => ({ code, text, description: labels.get(code) })),
    );
    for (const reason of request?.rejectReasons ?? []) expect(reason.description.trim()).not.toBe("");
  });

  // A host's closed field holds about 289 px at 390 wide: 36 characters of its 16 px font.
  it.each(packs)("the %s labels are short enough to be read whole in a field once picked", (_name, copy) => {
    expect(Object.values(copy.refundReasonLabels).filter((label) => label.length > 36)).toEqual([]);
  });

  it("a host reads the code and the words, never 99Food's own text beside them", async () => {
    const { h, orderId } = await refundRequested();
    const [first] = (await refundOf(h, orderId)).rejectReasons;
    expect(first).toEqual({ code: "430001", description: "Combinado: nova entrega" });
  });

  it("a known id that comes with another text is shown as sent, and goes back so", async () => {
    const base_reason_list = reasonList([["430001", "Something new"]]);
    const { h, http, orderId } = await refundRequested(undefined, { base_reason_list });
    const view = await refundOf(h, orderId);
    expect(view.rejectReasons).toEqual([{ code: "430001", description: "Something new" }]);

    await answered(h, view, { kind: "REJECT", reasonCode: "430001" });
    expect(JSON.parse(http.bodies(REFUND_PATH)[0]!)).toMatchObject({ base_reason_id: "430001", base_reason: "Something new" });
  });

  it("an id sent as a number, or twice, is one reason", async () => {
    const base_reason_list = [
      { base_reason_id: 430008, base_reason: "Other" },
      { base_reason_id: "430008", base_reason: "Other, again" },
    ];
    const { h, orderId } = await refundRequested(undefined, { base_reason_list });
    expect((await refundOf(h, orderId)).rejectReasons).toEqual([{ code: "430008", description: "Outro motivo" }]);
  });
});
