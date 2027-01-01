// @vitest-environment jsdom
/**
 * What the step form asks its scroll service for, in a browser (FUT-7310,
 * part A): the five blocks of "Regras" carry the mark a status-strip chip goes
 * to, a chip pressed is followed to its own block, and a block a change makes
 * appear is followed too. The whole `DiscountForm` is rendered; only the
 * library's two page movers are watched, since a test DOM has no layout to move.
 */
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { JSX } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { Fields } from "@12-apps/ui/form/total-form";

import { createDiscountsApiClient, type DiscountWireRecord, type WireTargetGroup } from "../api";
import { DiscountForm } from "../discount-form";
import { createFormatters } from "../format";
import { PT_BR_DISCOUNTS_WEB_COPY } from "../pt-BR";
import type { DiscountsResult, DiscountsTransport } from "../transport";
import HARNESS_TARGETS from "./fixtures/harness-targets.json";

const page = vi.hoisted(() => ({
  followBlock: vi.fn<(block: HTMLElement | null) => () => void>(() => () => undefined),
  revealBlock: vi.fn<(block: HTMLElement | null) => void>(),
}));

vi.mock("@12-apps/ui/utils", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@12-apps/ui/utils")>()),
  ...page,
}));

const copy = PT_BR_DISCOUNTS_WEB_COPY;
const formatters = createFormatters("pt-BR", "BRL");
const GROUPS = HARNESS_TARGETS as WireTargetGroup[];

function CurrencyField({ name, label }: { name: string; label: string }): JSX.Element {
  return <Fields.TextField name={name} label={label} />;
}

const COUPON_RULE: DiscountWireRecord = {
  id: "d-1",
  name: "R$ 5 no X-Salada",
  type: "FIXED_AMOUNT",
  percentOffBp: null,
  amountOffCents: 500,
  scope: "ITEM",
  trigger: "CODE",
  code: "XSALADA5",
  startsAt: null,
  endsAt: null,
  minSubtotalCents: null,
  usageLimit: null,
  perBuyerLimit: null,
  usageCount: 0,
  stackable: true,
  active: true,
  categoryIds: [],
  menuItemIds: ["item-x-salada"],
  createdAt: "2026-11-01T00:00:00.000Z",
};

function mount(): void {
  const transport: DiscountsTransport = {
    get: <T,>(): Promise<T> => Promise.resolve({ data: GROUPS } as T),
    send: <T,>(): Promise<DiscountsResult<T>> => Promise.resolve({ ok: true, data: null as T }),
  };
  render(
    <DiscountForm
      api={createDiscountsApiClient("/api/admin/harness", transport, formatters)}
      copy={copy}
      formatters={formatters}
      currencyField={CurrencyField}
      groups={GROUPS}
      editing={COUPON_RULE}
      onSaved={() => {}}
      onError={() => {}}
      onDirtyChange={() => {}}
    />,
  );
}

const rules = (): HTMLElement => screen.getByTestId("discount-steps-rules");
const marked = (name: string): NodeListOf<HTMLElement> => rules().querySelectorAll<HTMLElement>(`[data-reveal="${name}"]`);
/** The one block of the rules step with this mark. */
function block(name: string): HTMLElement {
  const found = marked(name);
  expect(found).toHaveLength(1);
  return found.item(0);
}
const press = (chip: string): void => void fireEvent.click(screen.getByTestId(`discount-strip-${chip}`));
const followed = (): unknown => page.followBlock.mock.lastCall?.[0];

afterEach(() => {
  cleanup();
  page.followBlock.mockClear();
  page.revealBlock.mockClear();
});

describe("the blocks a chip goes to, in a browser", () => {
  it("the rules step marks its five blocks, each once, around its own fields", () => {
    mount();
    press("limits");

    expect(within(block("activation")).getByTestId("total-form-field-code")).toBeTruthy();
    expect(within(block("window")).getByTestId("repetition")).toBeTruthy();
    expect(within(block("limits")).getByTestId("total-form-field-usageLimit")).toBeTruthy();
    expect(within(block("limits")).queryAllByTestId("discount-active")).toHaveLength(0);
    expect(within(block("switches")).getByTestId("discount-active")).toBeTruthy();
    expect(within(block("switches")).getByTestId("discount-stackable")).toBeTruthy();
    expect(within(block("firstOrder")).queryAllByTestId("total-form-field-usageLimit")).toHaveLength(0);
    expect(block("firstOrder").textContent).not.toBe("");
  });

  it.each([
    ["active", "switches"],
    ["stacking", "switches"],
    ["limits", "limits"],
    ["firstOrder", "firstOrder"],
    ["period", "window"],
    ["activation", "activation"],
  ])("the %s chip is followed to the %s block", async (chip, name) => {
    mount();
    press(chip);

    await waitFor(() => expect(page.followBlock).toHaveBeenCalled());
    expect(followed()).toBe(block(name));
  });

  it("a chip pressed again is followed again", async () => {
    mount();
    press("limits");
    await waitFor(() => expect(page.followBlock).toHaveBeenCalledTimes(1));

    press("firstOrder");
    await waitFor(() => expect(page.followBlock).toHaveBeenCalledTimes(2));
    expect(followed()).toBe(block("firstOrder"));
  });

  it("the days of the week, once asked for, are followed as they appear", async () => {
    mount();
    press("period");
    await waitFor(() => expect(page.followBlock).toHaveBeenCalledTimes(1));

    fireEvent.click(screen.getByTestId("repetition-specific"));
    await waitFor(() => expect(page.followBlock).toHaveBeenCalledTimes(2));
    expect(followed()).toBe(screen.getByTestId("schedule-builder"));
  });
});
