/**
 * What the step form asks its scroll service for, on a device (FUT-7310,
 * part A): a chip pressed gives its own block of "Regras" a `revealKey`, and
 * passing the last step gives one to the submit bar as it is drawn. The whole
 * `DiscountForm` is rendered under the `react-native` condition; the library's
 * `Box` and `Stack` are drawn as they are, and only what they are handed is
 * watched, since a test DOM has no scroller to move.
 */
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ComponentType, JSX, Ref } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { Fields } from "@12-apps/ui/form/total-form";

import { createDiscountsApiClient, type DiscountWireRecord, type WireTargetGroup } from "../api";
import { DiscountForm } from "../discount-form";
import { createFormatters } from "../format";
import { PT_BR_DISCOUNTS_WEB_COPY } from "../pt-BR";
import type { DiscountsResult, DiscountsTransport } from "../transport";
import HARNESS_TARGETS from "./fixtures/harness-targets.json";

/** Called with the node of every box drawn with a `revealKey`, and the key. */
const revealed = vi.hoisted(() => vi.fn<(node: HTMLElement, key: unknown) => void>());

type Watched = { revealKey?: unknown; ref?: Ref<HTMLElement> };

/** The library's own component, drawn as it is; its node is reported when it carries a `revealKey`. */
async function watching<Module extends object>(load: () => Promise<Module>, name: keyof Module & string): Promise<Module> {
  const real = await load();
  const Real = real[name] as ComponentType<Watched>;
  function Seen(props: Watched): JSX.Element {
    const { ref, revealKey } = props;
    const both = (node: HTMLElement | null): void => {
      if (node !== null && revealKey !== undefined) revealed(node, revealKey);
      if (typeof ref === "function") ref(node);
      else if (ref) ref.current = node;
    };
    return <Real {...props} ref={both} />;
  }
  return { ...real, [name]: Seen };
}

vi.mock("@12-apps/ui/layout/Box", (importOriginal) => watching(() => importOriginal<typeof import("@12-apps/ui/layout/Box")>(), "Box"));
vi.mock("@12-apps/ui/layout/Stack", (importOriginal) => watching(() => importOriginal<typeof import("@12-apps/ui/layout/Stack")>(), "Stack"));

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

const press = (testId: string): void => void fireEvent.click(screen.getByTestId(testId));
const lastNode = (): HTMLElement | undefined => revealed.mock.lastCall?.[0];
const holds = (testId: string): boolean => lastNode()?.contains(screen.getByTestId(testId)) === true;

afterEach(() => {
  cleanup();
  revealed.mockClear();
});

describe("what a device is asked to bring into view", () => {
  it("nothing carries a reveal key before a chip is pressed", () => {
    mount();
    expect(revealed).not.toHaveBeenCalled();
  });

  it("the limits chip gives the limits block a key, and no other block", async () => {
    mount();
    press("discount-strip-limits");

    await waitFor(() => expect(revealed).toHaveBeenCalled());
    expect(holds("total-form-field-usageLimit")).toBe(true);
    expect(holds("total-form-field-code")).toBe(false);
    expect(holds("discount-active")).toBe(false);
    expect(revealed.mock.lastCall?.[1]).toBeTypeOf("number");
  });

  it.each([
    ["active", "discount-active", "total-form-field-usageLimit"],
    ["stacking", "discount-stackable", "total-form-field-usageLimit"],
    ["activation", "total-form-field-code", "discount-active"],
    ["period", "repetition", "discount-active"],
  ])("the %s chip gives a key to the block that holds %s", async (chip, inside, outside) => {
    mount();
    press(`discount-strip-${chip}`);

    await waitFor(() => expect(revealed).toHaveBeenCalled());
    expect(holds(inside)).toBe(true);
    expect(holds(outside)).toBe(false);
  });

  it("passing the last step gives the submit bar, as it is drawn, a key", async () => {
    mount();
    press("discount-strip-limits");
    await waitFor(() => expect(revealed).toHaveBeenCalled());
    const before = revealed.mock.calls.length;

    press("discount-step-4-next");
    await waitFor(() => expect(revealed.mock.calls.length).toBeGreaterThan(before));
    expect(lastNode()).toBe(screen.getByTestId("discount-submit-bar"));
    expect(revealed.mock.lastCall?.[1]).toBeTypeOf("number");
  });
});
