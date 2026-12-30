import { act, renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { fieldsCap, LEAST_FIELDS, nextRoom, useCardFit, type Laid, type Room } from "../card-fit.native";

/** One layout of a card in a page: the fields as tall as they are, or as the cap lets them be. */
function layOut(page: { width: number; height: number }, around: number, fields: number, cap: number | undefined): Laid {
  const body = Math.min(fields, cap ?? fields);
  const column = around + body;
  return { page: Math.max(page.height, column), width: page.width, column, body, fields };
}

/** The layouts a device goes through until the card stops moving, from what was known before. */
function settle(page: { width: number; height: number }, around: number, fields: number, from: Room, turns = 7): { room: Room; laid: Laid } {
  const laid = layOut(page, around, fields, fieldsCap(from, layOut(page, around, fields, undefined)));
  const room = nextRoom(from, laid);
  return turns === 0 ? { room: from, laid } : settle(page, around, fields, room, turns - 1);
}

const UNKNOWN: Room = { width: 0, height: undefined };
const PHONE = { width: 390, height: 700 };

describe("the room of a card on a device", () => {
  it("ends the actions with the page when the fields are taller than what is left", () => {
    const { laid } = settle(PHONE, 400, 500, UNKNOWN);
    expect(laid).toMatchObject({ body: 300, column: 700, page: 700 });
  });

  it("leaves a card that fits as tall as it is", () => {
    const { laid } = settle(PHONE, 300, 200, UNKNOWN);
    expect(laid).toMatchObject({ body: 200, column: 500 });
  });

  it("lets the whole card scroll with the page when less than two fields would be left", () => {
    const { laid } = settle({ width: 700, height: 390 }, 300, 500, UNKNOWN);
    expect(laid.body).toBe(500);
  });

  it.each([
    ["one dp over the least", LEAST_FIELDS + 1, LEAST_FIELDS + 1],
    ["the least itself", LEAST_FIELDS, undefined],
  ])("caps the fields with %s left", (_case, left, cap) => {
    const laid: Laid = { page: 700, width: 390, column: 900, body: 500, fields: 500 };
    expect(fieldsCap({ width: 390, height: 400 + left }, laid)).toBe(cap);
  });

  it("measures again when the phone is turned, both ways", () => {
    const upright = settle(PHONE, 400, 500, UNKNOWN);
    const onItsSide = settle({ width: 700, height: 390 }, 300, 500, upright.room);
    expect(onItsSide.laid.body).toBe(500);
    expect(settle(PHONE, 400, 500, onItsSide.room).laid.column).toBe(700);
  });

  it("follows a page made shorter, and one made taller again under a card with room to spare", () => {
    const tall = settle(PHONE, 300, 200, UNKNOWN);
    const short = settle({ width: 390, height: 480 }, 300, 200, tall.room);
    expect(short.laid).toMatchObject({ body: 180, column: 480 });
    expect(nextRoom(short.room, { page: 700, width: 390, column: 480, body: 180, fields: 200 }).height).toBe(700);
  });

  it("knows nothing before the page is laid out", () => {
    expect(nextRoom(UNKNOWN, { page: 0, width: 0, column: 50, body: 50, fields: 50 })).toBe(UNKNOWN);
    expect(fieldsCap(UNKNOWN, { page: 0, width: 0, column: 0, body: 0, fields: 0 })).toBe(LEAST_FIELDS);
  });
});

/** Tell a box its layout, the way the device does. */
function tell(box: object, width: number, height: number): void {
  const onLayout: unknown = Reflect.get(box, "onLayout");
  if (typeof onLayout !== "function") throw new Error("the box does not measure itself");
  onLayout({ nativeEvent: { layout: { width, height } } });
}

describe("useCardFit", () => {
  it("holds the fields over the actions and says that some are scrolled away", () => {
    const { result } = renderHook(() => useCardFit());
    expect(result.current).toMatchObject({ scrolls: false, body: { scroll: true, maxHeight: LEAST_FIELDS } });

    // The first layout: the fields held short, with room to spare on the page.
    act(() => {
      tell(result.current.fields, 340, 500);
      tell(result.current.body, 340, LEAST_FIELDS);
      tell(result.current.column, 390, 400 + LEAST_FIELDS);
      tell(result.current.page, 390, 700);
    });
    expect(result.current).toMatchObject({ scrolls: true, body: { scroll: true, maxHeight: 300 } });

    // The keyboard hides nothing of a form that lost its long fields.
    act(() => {
      tell(result.current.fields, 340, 120);
      tell(result.current.body, 340, 120);
      tell(result.current.column, 390, 520);
    });
    expect(result.current).toMatchObject({ scrolls: false, body: { scroll: true } });
  });
});
