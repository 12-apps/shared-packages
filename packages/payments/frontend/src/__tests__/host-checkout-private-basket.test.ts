// @vitest-environment jsdom
import { cleanup, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { resolvePrivateBasket, useLatchedBasketReference } from "../host-checkout";

afterEach(cleanup);

describe("private checkout basket", () => {
  it("keeps the opening reference when the host cleans the URL", () => {
    const opened = renderHook<string | null, { reference: string | null }>(({ reference }) => useLatchedBasketReference(reference), {
      initialProps: { reference: "opened-basket" },
    });
    opened.rerender({ reference: null });
    expect(opened.result.current).toBe("opened-basket");
  });

  it("does not fall back to the ordinary cart while a private read is pending or refused", () => {
    expect(resolvePrivateBasket(null, { data: undefined, isPending: true })).toEqual({ kind: "ordinary" });
    expect(resolvePrivateBasket("buyer-basket", { data: undefined, isPending: true })).toEqual({ kind: "pending" });
    expect(resolvePrivateBasket("buyer-basket", { data: undefined, isPending: false })).toEqual({ kind: "refused" });
    expect(resolvePrivateBasket("buyer-basket", { data: null, isPending: false })).toEqual({ kind: "refused" });
    const basket = { lines: ["the selected item"] };
    expect(resolvePrivateBasket("buyer-basket", { data: basket, isPending: false })).toEqual({ kind: "selected", basket });
  });
});
