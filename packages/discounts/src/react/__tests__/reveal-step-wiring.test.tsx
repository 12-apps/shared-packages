// @vitest-environment jsdom
/**
 * The key of the "Regras" step reaches the step's own stack (FUT-9322): the
 * scroll service gives one for a chip whose block is not drawn
 * (`chip-fallback.native.test.tsx`), and the form hands it on. The service is
 * the real one but for that key, since the form draws every block today.
 */
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { ComponentType, JSX } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { Fields } from "@12-apps/ui/form/total-form";

import { createDiscountsApiClient, type DiscountWireRecord, type WireTargetGroup } from "../api";
import { DiscountForm } from "../discount-form";
import { createFormatters } from "../format";
import { PT_BR_DISCOUNTS_WEB_COPY } from "../pt-BR";
import type { DiscountsResult, DiscountsTransport } from "../transport";
import HARNESS_TARGETS from "./fixtures/harness-targets.json";

const STEP_KEY = 7;

vi.mock("../scroll-area", async (importOriginal) => {
  const real = await importOriginal<typeof import("../scroll-area")>();
  const useFormReveal: typeof real.useFormReveal = (frame) => ({ ...real.useFormReveal(frame), stepProps: { revealKey: STEP_KEY } });
  return { ...real, useFormReveal };
});

/** The library's own stack, drawn as it is, inside a mark when it carries a `revealKey`. */
vi.mock("@12-apps/ui/layout/Stack", async (importOriginal) => {
  const real = await importOriginal<typeof import("@12-apps/ui/layout/Stack")>();
  const Real = real.Stack as ComponentType<{ revealKey?: unknown }>;
  function Stack(props: { revealKey?: unknown }): JSX.Element {
    if (props.revealKey === undefined) return <Real {...props} />;
    return (
      <div data-testid={`revealed-${String(props.revealKey)}`}>
        <Real {...props} />
      </div>
    );
  }
  return { ...real, Stack };
});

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

afterEach(cleanup);

describe("the step a chip falls back to", () => {
  it("is the whole of the rules, and nothing else of the form", () => {
    mount();
    fireEvent.click(screen.getByTestId("discount-strip-limits"));

    const step = screen.getByTestId(`revealed-${STEP_KEY}`);
    expect(screen.getByTestId("discount-steps-rules").contains(step)).toBe(true);
    expect(step.textContent).toContain(copy.steps.rulesIntro);
    for (const id of ["total-form-field-code", "repetition", "total-form-field-usageLimit", "discount-active"]) {
      expect(step.contains(screen.getByTestId(id))).toBe(true);
    }
  });
});
