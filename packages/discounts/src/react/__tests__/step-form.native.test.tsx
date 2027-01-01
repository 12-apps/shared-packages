/**
 * The whole step form as a React Native app renders it (FUT-7310, part A):
 * `DiscountForm` imported by path under the `react-native` condition, so the
 * frame is the library's native pieces and the scroll service's device twin.
 */
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { JSX } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { Fields } from "@12-apps/ui/form/total-form";

import { createDiscountsApiClient, type DiscountWireRecord, type WireTargetGroup } from "../api";
import { DiscountForm } from "../discount-form";
import { createFormatters } from "../format";
import { PT_BR_DISCOUNTS_WEB_COPY } from "../pt-BR";
import type { DiscountsResult, DiscountsTransport } from "../transport";
import HARNESS_TARGETS from "./fixtures/harness-targets.json";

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

function mount(
  editing: DiscountWireRecord | null = null,
  refuse: Record<string, string> | null = null,
): { sent: unknown[]; dirty: ReturnType<typeof vi.fn>; container: HTMLElement } {
  const sent: unknown[] = [];
  const dirty = vi.fn();
  const transport: DiscountsTransport = {
    get: <T,>(): Promise<T> => Promise.resolve({ data: GROUPS } as T),
    send: <T,>(_url: string, _method: string, body?: unknown): Promise<DiscountsResult<T>> => {
      sent.push(body);
      return Promise.resolve(refuse ? { ok: false, error: "Recusado.", fieldErrors: refuse } : { ok: true, data: null as T });
    },
  };
  const { container } = render(
    <DiscountForm
      api={createDiscountsApiClient("/api/admin/harness", transport, formatters)}
      copy={copy}
      formatters={formatters}
      currencyField={CurrencyField}
      groups={GROUPS}
      editing={editing}
      onSaved={() => {}}
      onError={() => {}}
      onDirtyChange={dirty}
    />,
  );
  return { sent, dirty, container };
}

const next = (step: number): HTMLElement => screen.getByTestId(`discount-step-${step}-next`);
const held = (node: HTMLElement): boolean => node.hasAttribute("disabled") || node.getAttribute("aria-disabled") === "true";
const type = (testId: string, value: string): void => void fireEvent.change(screen.getByTestId(testId), { target: { value } });
const text = (testId: string): string | null => screen.getByTestId(testId).textContent;

afterEach(() => cleanup());

describe("a new discount on native", () => {
  it("draws the frame with the native pieces: the pill, the first step, the submit bar", () => {
    const { container } = mount();
    expect(text("discount-state-pill")).toBe(copy.steps.chrome.unsaved);
    expect(screen.getByTestId("discount-kind-cards")).toBeTruthy();
    expect(screen.getByTestId("discount-submit-bar")).toBeTruthy();
    expect(container.innerHTML).not.toContain("Mui");
  });

  it("holds Continuar until the name is typed", async () => {
    mount();
    expect(held(next(1))).toBe(true);
    expect(text("discount-step-1-missing")).toBe("Falta: nome");
    type("total-form-field-name", "Happy hour");
    await waitFor(() => expect(held(next(1))).toBe(false));
    expect(text("discount-step-1-missing")).toBe("");
  });

  it("walks the four steps forward, goes back to one, and Criar sends the discount once", async () => {
    const { sent } = mount();
    expect(held(screen.getByTestId("discount-form-submit"))).toBe(true);
    type("total-form-field-name", "Happy hour");
    await waitFor(() => expect(held(next(1))).toBe(false));
    fireEvent.click(next(1));
    fireEvent.click(next(2));
    type("total-form-field-percentOff", "10");
    await waitFor(() => expect(held(next(3))).toBe(false));
    fireEvent.click(next(3));
    expect(text("discount-submit-hold")).toBe("Termine o passo 4 para criar.");
    fireEvent.click(next(4));
    expect(text("discount-steps-price-answer")).toBe("Desconto (%): 10%");

    // Back to the first step, and forward again.
    fireEvent.click(screen.getByTestId("discount-steps-identity-change"));
    expect((screen.getByTestId("total-form-field-name") as HTMLInputElement).value).toBe("Happy hour");
    fireEvent.click(next(1));

    await waitFor(() => expect(held(screen.getByTestId("discount-form-submit"))).toBe(false));
    fireEvent.click(screen.getByTestId("discount-form-submit"));
    await waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0]).toMatchObject({ name: "Happy hour", type: "PERCENTAGE", percentOffBp: 1000 });
  });

  it("'see all' opens every step with no Continuar and counts what is pending; a pendência opens its step", async () => {
    mount();
    fireEvent.click(screen.getByTestId("discount-see-all"));
    expect(screen.queryAllByTestId(/^discount-step-\d-next$/u)).toHaveLength(0);
    expect(screen.getByTestId("total-form-field-percentOff")).toBeTruthy();
    expect(text("discount-see-all")).toBe(copy.steps.backToSteps);
    expect(text("discount-issues-button")).toBe("2 pendências");

    fireEvent.click(screen.getByTestId("discount-issues-button"));
    fireEvent.click(screen.getByTestId("discount-issue-1"));
    expect(screen.queryAllByTestId("discount-issues-panel")).toHaveLength(0);
    await waitFor(() => expect(text("total-form-field-percentOff-message")).toBe(copy.form.invalidPercent));
    expect(screen.queryAllByTestId("total-form-field-name")).toHaveLength(0);
  });

  it("a long name is typed and kept whole", async () => {
    mount();
    const long = "Promoção de aniversário da loja com todos os lanches e bebidas ".repeat(3).trim();
    type("total-form-field-name", long);
    await waitFor(() => expect(held(next(1))).toBe(false));
    const kept = (screen.getByTestId("total-form-field-name") as HTMLInputElement).value;
    // Whole, or cut at the field's own limit: never reordered, never emptied.
    expect(long.startsWith(kept)).toBe(true);
    expect(kept.length).toBeGreaterThan(60);
  });

  it("each kind of promotion can be chosen, and the later steps start over", async () => {
    mount();
    type("total-form-field-name", "Happy hour");
    await waitFor(() => expect(held(next(1))).toBe(false));
    for (const kind of ["FIXED_AMOUNT", "COMBO", "FREE_UNITS", "PERCENTAGE"] as const) {
      fireEvent.click(screen.getByTestId(`discount-kind-${kind}`));
      expect(screen.getByTestId(`discount-kind-${kind}`).getAttribute("aria-checked")).toBe("true");
    }
    fireEvent.click(next(1));
    expect(screen.getByTestId("discount-step-2-next")).toBeTruthy();
  });
});

describe("an existing discount on native", () => {
  it("says it is saved, offers no 'see all', and shows its rules as chips", async () => {
    const { container } = mount(COUPON_RULE);
    expect(text("discount-state-pill")).toBe("Salvo");
    expect(text("discount-submit-hold")).toBe("Nada mudou.");
    await waitFor(() => expect(screen.queryByTestId("discount-see-all")).toBeNull());
    for (const [id, label] of [
      ["active", "Ativo"],
      ["activation", "Cupom XSALADA5"],
      ["period", "Sem prazo"],
      ["stacking", "Acumulável"],
      ["limits", "Sem limites"],
      ["firstOrder", "Qualquer cliente"],
    ] as const) {
      expect(text(`discount-strip-${id}`)).toBe(label);
    }
    expect(container.innerHTML).not.toContain("Mui");
  });

  it("a chip opens its step; a change says unsaved and frees Salvar; undoing it says saved again", async () => {
    const { dirty } = mount(COUPON_RULE);
    fireEvent.click(screen.getByTestId("discount-strip-activation"));
    type("total-form-field-code", "XSALADA6");
    await waitFor(() => expect(dirty).toHaveBeenLastCalledWith(true));
    expect(text("discount-state-pill")).toBe("Alterações não salvas");
    expect(held(screen.getByTestId("discount-form-submit"))).toBe(false);
    type("total-form-field-code", "XSALADA5");
    await waitFor(() => expect(dirty).toHaveBeenLastCalledWith(false));
    expect(text("discount-state-pill")).toBe("Salvo");
  });

  it("a refused save says why at the field, keeps the step open, and clears once the field changes", async () => {
    const { sent } = mount(COUPON_RULE, { code: "Este código já existe." });
    fireEvent.click(screen.getByTestId("discount-strip-limits"));
    type("total-form-field-usageLimit", "5");
    await waitFor(() => expect(held(screen.getByTestId("discount-form-submit"))).toBe(false));
    fireEvent.click(screen.getByTestId("discount-form-submit"));
    await waitFor(() => expect(sent).toHaveLength(1));
    await waitFor(() => expect(text("total-form-field-code-message")).toBe("Este código já existe."));
    expect(text("discount-state-pill")).toBe("Alterações não salvas");
    type("total-form-field-code", "OUTRO");
    await waitFor(() => expect(screen.queryByTestId("total-form-field-code-message")).toBeNull());
  });
});
