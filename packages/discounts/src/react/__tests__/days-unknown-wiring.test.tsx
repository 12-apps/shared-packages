// @vitest-environment jsdom
import { render, within } from "@testing-library/react";
import { afterEach, describe, expect, expectTypeOf, it, vi } from "vitest";

import { Fields } from "@12-apps/ui/form/total-form";

import type { DiscountWireRecord } from "../api";
import { createWebDiscounts } from "../create-web-discounts";
import { DaysUnknownMarker, type DiscountsTimeZoneSettings } from "../days-unknown-notice";
import { PT_BR_DISCOUNTS_WEB_COPY } from "../pt-BR";
import type { DiscountsTransport } from "../transport";
import { reach } from "./step-form-shim";

/**
 * FUT-4482, review round 5 (B3, N5): what the round-four tests left unasserted.
 * The marker under a row's name is hidden from `lg` up — jsdom has no window to
 * resize, so the media queries are answered for a width — the
 * standalone form passes the host's time-zone link through, and the link's
 * config is one shape or the other, never both.
 */

const copy = PT_BR_DISCOUNTS_WEB_COPY;

/** A window this many px wide, for the `min-width` and `max-width` queries the surface asks. */
function windowAt(width: number): void {
  vi.stubGlobal("matchMedia", (query: string) => {
    const [, side, px] = /\((min|max)-width:\s*([\d.]+)px\)/u.exec(query) ?? [];
    const matches = side === "min" ? width >= Number(px) : side === "max" && width <= Number(px);
    return { matches, media: query, addEventListener: () => {}, removeEventListener: () => {} };
  });
}

afterEach(() => void vi.unstubAllGlobals());

describe("the marker under a row's name (B3)", () => {
  it("shows below lg and hides from lg up, by its own media rule", () => {
    // MUI's default lg is 1200px; md, at 900px, changes nothing.
    const shown = [899, 900, 1199, 1200].map((width) => {
      windowAt(width);
      const { unmount } = render(<DaysUnknownMarker copy={copy} />);
      const { display } = getComputedStyle(reach("discount-days-unknown-marker"));
      unmount();
      return [width, display];
    });
    expect(shown).toEqual([[899, "block"], [900, "block"], [1199, "block"], [1200, "none"]]);
  });
});

const UNKNOWN: DiscountWireRecord = {
  id: "d-1",
  name: "Semana",
  type: "PERCENTAGE",
  percentOffBp: 1_000,
  amountOffCents: null,
  scope: "ORDER",
  trigger: "AUTOMATIC",
  code: null,
  startsAt: "2026-11-09T15:00:00.000Z",
  endsAt: "2026-11-20T15:00:00.000Z",
  daysUnknown: true,
  minSubtotalCents: null,
  usageLimit: null,
  perBuyerLimit: null,
  usageCount: 0,
  stackable: true,
  active: true,
  categoryIds: [],
  menuItemIds: [],
  createdAt: "2026-11-01T00:00:00.000Z",
};

const transport: DiscountsTransport = {
  get: <T,>(): Promise<T> => Promise.resolve({ data: [] } as T),
  send: () => Promise.resolve({ ok: true, data: null as never }),
};

describe("the standalone DiscountForm (B3)", () => {
  it("passes the host's time-zone link through to the days-unknown notice", () => {
    const { DiscountForm } = createWebDiscounts({
      apiBase: "/api/admin/loja",
      copy,
      locale: "pt-BR",
      currency: "BRL",
      currencyField: ({ name, label }) => <Fields.TextField name={name} label={label} />,
      onError: () => {},
      transport,
      wholeDays: true,
      timeZoneSettings: { href: "/admin/loja/config#fuso" },
    });
    render(<DiscountForm editing={UNKNOWN} groups={[]} onSaved={() => {}} />);
    const notice = reach("discount-days-unknown");
    expect(within(notice).getByRole("link", { name: copy.window.openTimeZone }).getAttribute("href")).toBe(
      "/admin/loja/config#fuso",
    );
  });
});

describe("DiscountsTimeZoneSettings (N5)", () => {
  it("is a link or a handler, never both and never neither", () => {
    expectTypeOf<{ href: string }>().toMatchTypeOf<DiscountsTimeZoneSettings>();
    expectTypeOf<{ onClick: () => void }>().toMatchTypeOf<DiscountsTimeZoneSettings>();
    // @ts-expect-error — both at once: which one wins would be a guess.
    const both: DiscountsTimeZoneSettings = { href: "/fuso", onClick: () => {} };
    // @ts-expect-error — neither: a notice link to nowhere.
    const neither: DiscountsTimeZoneSettings = {};
    expect([both, neither]).toHaveLength(2);
  });
});
