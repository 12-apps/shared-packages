import { describe, expect, it } from "vitest";

import { createDiscountBody, updateDiscountBody } from "../mcp";
import { PT_BR_DISCOUNTS_SERVER_COPY } from "../pt-BR";
import { toDiscountScalars, toDiscountWriteInput, type DiscountWriteBody } from "../validate";

/**
 * Unit: a discount made for ONE buyer (`forBuyerId`) on the write path.
 *
 * The buyer is fixed when the discount is created: a create may name one, an
 * update may not, and the scalars of a write that names none carry no key at
 * all — so a store spreading them into its update leaves the stored buyer
 * where it was, and the editor that cannot show the field cannot erase it.
 */

function body(overrides: Partial<DiscountWriteBody> = {}): DiscountWriteBody {
  return {
    name: "Cupom para Bianca · BIANCA10",
    type: "PERCENTAGE",
    percentOffBp: 1_000,
    scope: "ORDER",
    trigger: "CODE",
    code: "BIANCA10",
    stackable: true,
    active: true,
    ...overrides,
  };
}

function scalarsOf(overrides: Partial<DiscountWriteBody>) {
  return toDiscountScalars(toDiscountWriteInput(body(overrides)), PT_BR_DISCOUNTS_SERVER_COPY);
}

describe("a discount made for one buyer, on a write", () => {
  it("stores the buyer a create names", () => {
    expect(scalarsOf({ forBuyerId: "u-bianca" }).forBuyerId).toBe("u-bianca");
  });

  it("carries no buyer key at all when the body names none, so a stored one is kept", () => {
    expect("forBuyerId" in scalarsOf({})).toBe(false);
    expect("forBuyerId" in scalarsOf({ forBuyerId: null })).toBe(false);
  });

  it("is accepted on a create body and refused on an update body", () => {
    const wire = { ...body(), forBuyerId: "u-bianca" };
    expect(createDiscountBody.safeParse(wire).success).toBe(true);
    expect(updateDiscountBody.safeParse(wire).success).toBe(false);
  });

  it("refuses a blank buyer on a create body", () => {
    expect(createDiscountBody.safeParse({ ...body(), forBuyerId: "" }).success).toBe(false);
  });
});
