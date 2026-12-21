import { describe, expect, it } from "vitest";

import { parseJsonSafeIntegers } from "../core/json-safe-integers";

/**
 * FUT-7702: a delivery whose ids are 64-bit integers on the wire (99Food's
 * 19-digit `order_id`) keeps every digit; everything else reads as `JSON.parse`.
 */

describe("parseJsonSafeIntegers", () => {
  it("[T7] a 19-digit id arrives as its exact decimal string", () => {
    const raw = '{"order_id":5764607523034234881,"shop_id":-5764607523034234882,"list":[9007199254740993]}';
    expect(parseJsonSafeIntegers(raw)).toEqual({
      order_id: "5764607523034234881",
      shop_id: "-5764607523034234882",
      list: ["9007199254740993"],
    });
    // The digit JSON.parse loses is the whole point.
    expect(String((JSON.parse(raw) as { order_id: number }).order_id)).not.toBe("5764607523034234881");
  });

  it("leaves safe integers, fractions, exponents and every string as JSON.parse reads them", () => {
    const raw =
      '{"n":9007199254740991,"neg":-12,"f":12345678901234567890.5,"e":1e30,"s":"5764607523034234881","q":"a \\"99999999999999999999\\" b","t":true,"z":null}';
    expect(parseJsonSafeIntegers(raw)).toEqual(JSON.parse(raw));
  });

  it("throws exactly where JSON.parse throws", () => {
    for (const raw of ["", "{", "{order_id: 1}", "[01]", "57646075230342348811x", "{12345678901234567890:1}", "[12345678901234567890 1]"]) {
      expect(() => JSON.parse(raw)).toThrow();
      expect(() => parseJsonSafeIntegers(raw)).toThrow();
    }
  });
});
