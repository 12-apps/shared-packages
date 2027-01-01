/** A rule as a tile and as a row, drawn by the native half of the library (FUT-9322). */
import { cleanup, fireEvent, screen } from "@testing-library/react";
import type { JSX } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { CardActionsProvider } from "@12-apps/ui/data-display/CardKit";
import { DataViewsCopyProvider } from "@12-apps/ui/data-display/DataViews";

import { STORY_DISCOUNTS, STORY_GROUPS, StoryCurrencyField, storyTransport } from "../__stories__/fixtures";
import { createDiscountsApiClient, type DiscountWireRecord } from "../api";
import { completeWebCopy } from "../copy-fallback";
import { DiscountCard } from "../discount-card";
import { DiscountListCard } from "../discount-list-card";
import { createFormatters, formatWindow } from "../format";
import { PT_BR_DISCOUNTS_WEB_COPY } from "../pt-BR";
import { useDiscountRows, type DiscountListItem } from "../row";

import { mount } from "./device-fixture.native";

const COPY = completeWebCopy(PT_BR_DISCOUNTS_WEB_COPY, "pt-BR");
const formatters = createFormatters("pt-BR", "BRL");
const menu = {
  api: createDiscountsApiClient("/api/admin/my-store", storyTransport(), formatters),
  copy: COPY,
  formatters,
  currencyField: StoryCurrencyField,
  groups: STORY_GROUPS,
  onError: () => {},
};

/** One story rule, as the list hands it to its cards. */
function One({ id, children }: { id: string; children: (row: DiscountListItem) => JSX.Element }) {
  const rows = useDiscountRows(STORY_DISCOUNTS, formatters, COPY, undefined);
  return (
    <DataViewsCopyProvider copy={COPY.dataViews}>
      <CardActionsProvider tenantSlug="" onRefresh={() => {}} errorTitle="" errorDismissLabel="">
        {children(rows.find((row) => row.id === id) as DiscountListItem)}
      </CardActionsProvider>
    </DataViewsCopyProvider>
  );
}

/** Side by side, taking a second line when the phone is too narrow. */
function expectWrappingRow(piece: HTMLElement): void {
  const row = getComputedStyle(piece.parentElement as HTMLElement);
  expect([row.flexDirection, row.flexWrap]).toEqual(["row", "wrap"]);
}

const onToggleSelect = vi.fn<() => void>();
const selection = { selected: false, onToggleSelect, scale: 1 } as Parameters<typeof DiscountCard>[0]["selection"];

afterEach(() => {
  cleanup();
  onToggleSelect.mockClear();
});

describe("a rule as a tile", () => {
  const tile = (id: string) =>
    mount(<One id={id}>{(row) => <DiscountCard row={row} selection={selection} {...menu} />}</One>);

  it("names a coupon by its code, and no pause on a running rule", () => {
    tile("d-percent");
    expect(screen.getByText("10% de boas-vindas")).toBeTruthy();
    expect(screen.getByTestId("discount-card-trigger-d-percent").textContent).toBe("BEMVINDO10");
    expect(screen.queryAllByTestId("discount-card-paused-d-percent")).toHaveLength(0);
    expectWrappingRow(screen.getByTestId("discount-card-scope-d-percent"));
  });

  it("draws the offer's picture where a rule has no photo", () => {
    tile("d-percent");
    expect(screen.getByTestId("icon-LocalOfferOutlined")).toBeTruthy();
  });

  it("says a paused rule is paused, and what it covers", () => {
    tile("d-paused");
    expect(screen.getByTestId("discount-card-paused-d-paused").textContent).toBe(COPY.card.paused);
    expect(screen.getByTestId("discount-card-scope-d-paused").textContent).toBe(COPY.labels.scope.COMBO);
  });
});

describe("a rule as a row", () => {
  const line = (id: string) =>
    mount(<One id={id}>{(row) => <DiscountListCard row={row} selection={selection} {...menu} />}</One>);

  it("leads with the offer's picture", () => {
    line("d-percent");
    expect(screen.getByTestId("icon-LocalOfferOutlined")).toBeTruthy();
  });

  it("says its period on its line and among its facts", () => {
    line("d-category");
    const period = formatWindow(STORY_DISCOUNTS.find((rule) => rule.id === "d-category") as DiscountWireRecord, formatters, COPY);
    fireEvent.click(screen.getByText("Bebidas em agosto"));
    const periods = screen.getAllByText(period);
    expect(periods).toHaveLength(2);
    expectWrappingRow(periods[1] as HTMLElement);
  });

  it("opens on its numbers and the names of what it covers", () => {
    line("d-category");
    fireEvent.click(screen.getByText("Bebidas em agosto"));
    expect(screen.getByText(COPY.card.ruleHeading)).toBeTruthy();
    expect(screen.getByText("Bebidas")).toBeTruthy();
    expect(screen.getByText(`214 / ${COPY.card.unlimited}`)).toBeTruthy();
  });

  it("says a rule over the whole order covers the whole order", () => {
    line("d-percent");
    fireEvent.click(screen.getByText("10% de boas-vindas"));
    expect(screen.getAllByText(COPY.card.wholeOrder).length).toBeGreaterThan(0);
    expect(screen.getByText("87 / 500")).toBeTruthy();
  });
});
