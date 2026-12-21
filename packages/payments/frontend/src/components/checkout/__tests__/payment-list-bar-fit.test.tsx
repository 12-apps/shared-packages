// @vitest-environment jsdom
/**
 * FUT-7560 R1 U1 — the bar the CPF moved into (FUT-7528) grew taller than a
 * phone's screen with its keyboard open (444 px in 380), and a bar stuck to
 * the bottom that tall covered every card field at every scroll position. Past
 * `BAR_MAX_SHARE` of the visible screen it is handed `stuck={false}` and scrolls
 * with the page; below it, it sticks as before.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { useRef, type JSX } from "react";

import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";

import type { CheckoutBillingAddress } from "../list/types";
import { BAR_MAX_SHARE, BAR_RESTICK_SHARE, barMayStick, useBarStuck } from "../list/bar-fit";
import { handOffStore, onPageStore, renderList, stubClient } from "./list-harness";

/** Every box measures `height` tall; the screen is `viewport` tall. */
function screenOf(viewport: number, height: number): void {
  vi.spyOn(window, "innerHeight", "get").mockReturnValue(viewport);
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue({ width: 320, height, top: 0, left: 0, right: 320, bottom: height, x: 0, y: 0, toJSON: () => ({}) } as DOMRect);
}

/** The bar measures whatever `box.height` holds when it is asked: the tests change it. */
const box = { height: 0 };
function liveScreen(viewport: number, height: number): void {
  box.height = height;
  vi.spyOn(window, "innerHeight", "get").mockImplementation(() => viewport);
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(() => ({ width: 320, height: box.height, top: 0, left: 0, right: 320, bottom: box.height, x: 0, y: 0, toJSON: () => ({}) }) as DOMRect);
}

/** jsdom has no ResizeObserver: this one hands its callbacks to the test. */
const observed: Array<() => void> = [];
class FakeResizeObserver {
  constructor(private readonly callback: () => void) {}
  observe(): void {
    observed.push(this.callback);
  }
  disconnect(): void {
    const at = observed.indexOf(this.callback);
    if (at >= 0) observed.splice(at, 1);
  }
  unobserve(): void {}
}
async function barResized(height: number): Promise<void> {
  box.height = height;
  await act(async () => observed.forEach((callback) => callback()));
}

const scrolled = vi.fn();
const nativeScroll = Element.prototype.scrollIntoView;

beforeEach(() => {
  window.sessionStorage.clear();
  scrolled.mockReset();
  Element.prototype.scrollIntoView = scrolled;
});
afterEach(() => {
  Element.prototype.scrollIntoView = nativeScroll;
  vi.unstubAllGlobals();
  observed.length = 0;
  vi.restoreAllMocks();
  cleanup();
});

/** Something in the bar to hold the focus, as the CPF after Pix or Pagar after the CVV does. */
async function focusInBar(bar: HTMLElement): Promise<HTMLElement> {
  const target = bar.querySelector<HTMLElement>("input, button:not([disabled]), [tabindex]");
  if (!target) throw new Error("nothing focusable in the bar");
  await act(async () => HTMLElement.prototype.focus.call(target));
  await waitFor(() => expect(document.activeElement).toBe(target));
  return target;
}

describe("the share of the screen the bar may cover and stick", () => {
  it("lets a bar taller than the share go, and keeps one under it", () => {
    expect(BAR_MAX_SHARE).toBe(0.8);
    expect(barMayStick(444, 380)).toBe(false); // 320x380, the keyboard open
    expect(barMayStick(375, 420)).toBe(false); // 390x420
    expect(barMayStick(444, 568)).toBe(true); // 320x568
    expect(barMayStick(375, 844)).toBe(true); // 390x844
    expect(barMayStick(500, 0)).toBe(true); // no layout measured
  });

  it("asks a bar that scrolls with the page to come back well under the line before it sticks again", () => {
    expect(BAR_RESTICK_SHARE).toBeLessThan(BAR_MAX_SHARE);
    expect(barMayStick(390, 500)).toBe(true); // sticking: under 80%
    expect(barMayStick(390, 500, false)).toBe(false); // in the flow: not under 72% yet
    expect(barMayStick(350, 500, false)).toBe(true);
  });
});

describe("the phone's bar against the screen (FUT-7560 R1 U1)", () => {
  it("scrolls with the page when it is taller than the screen allows — the card fields above it can be reached", async () => {
    screenOf(380, 444);
    renderList({ config: onPageStore(), client: stubClient([]), taxIdOnFile: false });
    const bar = await screen.findByTestId("list-pay-bar");
    await waitFor(() => expect(getComputedStyle(bar).position).toBe("static"));
  });

  it("sticks to the bottom while it leaves the screen room", async () => {
    screenOf(844, 375);
    renderList({ config: onPageStore(), client: stubClient([]), taxIdOnFile: false });
    const bar = await screen.findByTestId("list-pay-bar");
    await waitFor(() => expect(getComputedStyle(bar).position).toBe("sticky"));
  });
});

describe("the bar measured again after the page has loaded (FUT-7560 R2-1)", () => {
  it("lets go when the keyboard opens and only the visual viewport shrinks", async () => {
    liveScreen(844, 375);
    const visual = Object.assign(new EventTarget(), { height: 844 });
    vi.stubGlobal("visualViewport", visual);
    renderList({ config: onPageStore(), client: stubClient([]), taxIdOnFile: false });
    const bar = await screen.findByTestId("list-pay-bar");
    await waitFor(() => expect(getComputedStyle(bar).position).toBe("sticky"));
    visual.height = 380;
    await act(async () => visual.dispatchEvent(new Event("resize")));
    await waitFor(() => expect(getComputedStyle(bar).position).toBe("static"));
  });

  it("lets go when the window itself gets shorter", async () => {
    let viewport = 844;
    liveScreen(844, 375);
    vi.spyOn(window, "innerHeight", "get").mockImplementation(() => viewport);
    renderList({ config: onPageStore(), client: stubClient([]), taxIdOnFile: false });
    const bar = await screen.findByTestId("list-pay-bar");
    await waitFor(() => expect(getComputedStyle(bar).position).toBe("sticky"));
    viewport = 380;
    await act(async () => window.dispatchEvent(new Event("resize")));
    await waitFor(() => expect(getComputedStyle(bar).position).toBe("static"));
  });

  it("lets go when the bar itself grows past the share — the CPF block opening in it", async () => {
    vi.stubGlobal("ResizeObserver", FakeResizeObserver);
    liveScreen(500, 375);
    renderList({ config: onPageStore(), client: stubClient([]), taxIdOnFile: false });
    const bar = await screen.findByTestId("list-pay-bar");
    await waitFor(() => expect(getComputedStyle(bar).position).toBe("sticky"));
    await barResized(444);
    await waitFor(() => expect(getComputedStyle(bar).position).toBe("static"));
  });

  it("does not stick again on a small shrink near the line — typing in it never flaps the bar", async () => {
    vi.stubGlobal("ResizeObserver", FakeResizeObserver);
    liveScreen(500, 444);
    renderList({ config: onPageStore(), client: stubClient([]), taxIdOnFile: false });
    const bar = await screen.findByTestId("list-pay-bar");
    await waitFor(() => expect(getComputedStyle(bar).position).toBe("static"));
    await barResized(390); // under 80% of 500, not under 72%
    expect(getComputedStyle(bar).position).toBe("static");
    await barResized(350);
    await waitFor(() => expect(getComputedStyle(bar).position).toBe("sticky"));
  });
});

/**
 * Every <label> measures `labels.height` (a field's own name, input and
 * complaint), every other box `box.height`; the screen is `viewport` tall.
 */
const labels = { height: 0 };
function liveLabels(viewport: number, height: number, labelHeight: number): void {
  box.height = height;
  labels.height = labelHeight;
  vi.spyOn(window, "innerHeight", "get").mockImplementation(() => viewport);
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
    const tall = this.tagName === "LABEL" ? labels.height : box.height;
    return { width: 320, height: tall, top: 0, left: 0, right: 320, bottom: tall, x: 0, y: 0, toJSON: () => ({}) } as DOMRect;
  });
}

/** The bar and the focused field's <label> grow or shrink together: its complaint drawn or dropped. */
async function messageLine(barHeight: number, labelHeight: number): Promise<void> {
  labels.height = labelHeight;
  await barResized(barHeight);
}

const PHONE_MESSAGE = "O celular precisa de DDD e 9 dígitos.";

/** InfinitePay's store, its row chosen: the Celular is asked in the bar and takes the focus. */
async function celularFocused(): Promise<{ bar: HTMLElement; field: HTMLInputElement }> {
  renderList({ config: handOffStore(), client: stubClient([]), taxIdOnFile: false });
  const payBar = await screen.findByTestId("list-pay-bar");
  await screen.findByTestId("list-option-HAND_OFF-radio");
  tap("list-option-HAND_OFF");
  const field = (await screen.findByTestId("list-buyer-phone")) as HTMLInputElement;
  await waitFor(() => expect(document.activeElement).toBe(field));
  expect(payBar.contains(field)).toBe(true);
  return { bar: payBar, field };
}

const typePhone = (field: HTMLInputElement, value: string): void => {
  fireEvent.change(field, { target: { value } });
};

/** The hook alone, on a bar with one field in a <label>: the effect re-runs when `enabled` or `letGo` flips. */
function HeldBar({ enabled, letGo = false }: { enabled: boolean; letGo?: boolean }): JSX.Element {
  const body = useRef<HTMLDivElement>(null);
  const stuck = useBarStuck(body, "list-pay-bar", enabled, letGo);
  return (
    <div data-testid="list-pay-bar" data-stuck={String(stuck)}>
      <div ref={body}>
        <label>
          Celular
          <input data-testid="held-field" />
        </label>
      </div>
    </div>
  );
}

describe("the bar after a refusal's let-go ends (FUT-7610)", () => {
  it("decides a bar in the page flow when the let-go began as in the flow, even under the line it shrank to — 75% of 568", async () => {
    vi.stubGlobal("ResizeObserver", FakeResizeObserver);
    liveScreen(568, 500); // 88%: in the page flow by the share
    const { rerender } = render(<HeldBar enabled />);
    const held = screen.getByTestId("list-pay-bar");
    await waitFor(() => expect(held.dataset.stuck).toBe("false"));
    rerender(<HeldBar enabled letGo />);
    await barResized(428); // 75%: between the two lines while let go
    rerender(<HeldBar enabled />);
    await waitFor(() => expect(held.dataset.stuck).toBe("false"));
  });

  it("forgets the let-go that ended while the computer's column was shown — back on the phone at 75% the bar pins", async () => {
    vi.stubGlobal("ResizeObserver", FakeResizeObserver);
    liveScreen(568, 500); // 88%: in the page flow by the share when the refusal lets it go
    const { rerender } = render(<HeldBar enabled />);
    const held = screen.getByTestId("list-pay-bar");
    await waitFor(() => expect(held.dataset.stuck).toBe("false"));
    rerender(<HeldBar enabled letGo />);
    rerender(<HeldBar enabled={false} letGo />);
    await waitFor(() => expect(held.dataset.stuck).toBe("true"));
    rerender(<HeldBar enabled={false} />); // the buyer acts while the column is shown
    await barResized(428); // 75%: the column's pinned bar keeps its pin under BAR_MAX_SHARE
    rerender(<HeldBar enabled />);
    await waitFor(() => expect(held.dataset.stuck).toBe("true"));
  });
});

describe("the bar holds its place while the field in it is typed (FUT-7528 R2 U3)", () => {
  it("stays pinned while the focused Celular gains and loses its message — 320x380", async () => {
    vi.stubGlobal("ResizeObserver", FakeResizeObserver);
    liveLabels(380, 284, 100); // 75%: the bar sticks
    const { bar, field } = await celularFocused();
    await waitFor(() => expect(getComputedStyle(bar).position).toBe("sticky"));
    // A partial phone: the message under the field takes the bar to 82%, past the share.
    typePhone(field, "(11) 9876");
    await screen.findByText(PHONE_MESSAGE);
    await messageLine(310, 126);
    expect(getComputedStyle(bar).position).toBe("sticky");
    await waitFor(() => expect(document.activeElement).toBe(field));
    // The last digit clears it: still the same place.
    typePhone(field, "(11) 98765-4321");
    await waitFor(() => expect(screen.queryByText(PHONE_MESSAGE)).toBeNull());
    await messageLine(284, 100);
    expect(getComputedStyle(bar).position).toBe("sticky");
  });

  it("scrolls with the page from the start when it is too tall, message or not", async () => {
    vi.stubGlobal("ResizeObserver", FakeResizeObserver);
    liveLabels(380, 444, 100); // 117%: never pinned
    const { bar, field } = await celularFocused();
    await waitFor(() => expect(getComputedStyle(bar).position).toBe("static"));
    typePhone(field, "(11) 9876");
    await screen.findByText(PHONE_MESSAGE);
    await messageLine(470, 126);
    expect(getComputedStyle(bar).position).toBe("static");
    typePhone(field, "(11) 98765-4321");
    await waitFor(() => expect(screen.queryByText(PHONE_MESSAGE)).toBeNull());
    await messageLine(444, 100);
    expect(getComputedStyle(bar).position).toBe("static");
  });

  it("decides again once the focus leaves the bar", async () => {
    vi.stubGlobal("ResizeObserver", FakeResizeObserver);
    liveLabels(380, 284, 100);
    const { bar, field } = await celularFocused();
    await waitFor(() => expect(getComputedStyle(bar).position).toBe("sticky"));
    typePhone(field, "(11) 9876");
    await screen.findByText(PHONE_MESSAGE);
    await messageLine(310, 126);
    expect(getComputedStyle(bar).position).toBe("sticky");
    // The focus back on the row's radio, outside the bar.
    await act(async () => HTMLElement.prototype.focus.call(screen.getByTestId("list-option-HAND_OFF-radio")));
    await waitFor(() => expect(getComputedStyle(bar).position).toBe("static"));
  });

  it("decides again when the focus moves to the save checkbox in the bar — 320x380", async () => {
    vi.stubGlobal("ResizeObserver", FakeResizeObserver);
    liveLabels(380, 284, 100);
    const { bar, field } = await celularFocused();
    await waitFor(() => expect(getComputedStyle(bar).position).toBe("sticky"));
    typePhone(field, "(11) 9876");
    await screen.findByText(PHONE_MESSAGE);
    await messageLine(310, 126); // 82%: pinned only while the Celular keeps the focus
    expect(getComputedStyle(bar).position).toBe("sticky");
    // "Salvar meus dados", inside the bar: the Celular's message now counts, and 82% is past the share.
    const save = within(screen.getByTestId("list-save-profile-row")).getByRole("checkbox");
    expect(bar.contains(save)).toBe(true);
    await act(async () => HTMLElement.prototype.focus.call(save));
    await waitFor(() => expect(getComputedStyle(bar).position).toBe("static"));
  });

  it("keeps the hold when the effect runs again with the field focused", async () => {
    vi.stubGlobal("ResizeObserver", FakeResizeObserver);
    liveLabels(380, 284, 100);
    const { rerender } = render(<HeldBar enabled />);
    const held = screen.getByTestId("list-pay-bar");
    await act(async () => HTMLElement.prototype.focus.call(screen.getByTestId("held-field")));
    expect(held.dataset.stuck).toBe("true");
    // The `enabled` switch (the summary column on a rotation) runs the effect again, focus still in the field.
    rerender(<HeldBar enabled={false} />);
    rerender(<HeldBar enabled />);
    await waitFor(() => expect(document.activeElement).toBe(screen.getByTestId("held-field")));
    // Its message drawn after the re-run: 82%, held because the field kept the focus.
    await messageLine(310, 126);
    expect(held.dataset.stuck).toBe("true");
  });

  it("never holds a pin over a bar taller than the screen", async () => {
    vi.stubGlobal("ResizeObserver", FakeResizeObserver);
    liveLabels(380, 284, 100);
    const { bar } = await celularFocused();
    await waitFor(() => expect(getComputedStyle(bar).position).toBe("sticky"));
    await messageLine(400, 216);
    await waitFor(() => expect(getComputedStyle(bar).position).toBe("static"));
  });
});

describe("the focus in the bar once the bar has moved (FUT-7560 R2 U2-1, U2-2)", () => {
  it("brings the focus back into view when the bar drops into the page flow under it", async () => {
    vi.stubGlobal("ResizeObserver", FakeResizeObserver);
    // The field's own <label> keeps its height: what grows is the bar around it (a block opening in it).
    liveLabels(500, 375, 90);
    renderList({ config: onPageStore(), client: stubClient([]), taxIdOnFile: false });
    const bar = await screen.findByTestId("list-pay-bar");
    await waitFor(() => expect(getComputedStyle(bar).position).toBe("sticky"));
    const focused = await focusInBar(bar);
    const before = scrolled.mock.calls.length;
    await barResized(444);
    await waitFor(() => expect(getComputedStyle(bar).position).toBe("static"));
    await waitFor(() => expect(scrolled.mock.contexts.slice(before)).toContain(focused));
    expect(scrolled.mock.calls.at(-1)?.[0]).toEqual({ block: "nearest" });
  });

  it("brings the focus back into view when the bar in the flow changes height under it", async () => {
    vi.stubGlobal("ResizeObserver", FakeResizeObserver);
    liveScreen(380, 444);
    renderList({ config: onPageStore(), client: stubClient([]), taxIdOnFile: false });
    const bar = await screen.findByTestId("list-pay-bar");
    await waitFor(() => expect(getComputedStyle(bar).position).toBe("static"));
    const focused = await focusInBar(bar);
    const before = scrolled.mock.calls.length;
    await barResized(423);
    await waitFor(() => expect(scrolled.mock.contexts.slice(before)).toContain(focused));
  });

  it("leaves the page alone when the focus is not in the bar", async () => {
    vi.stubGlobal("ResizeObserver", FakeResizeObserver);
    liveScreen(500, 375);
    renderList({ config: onPageStore(), client: stubClient([]), taxIdOnFile: false });
    const bar = await screen.findByTestId("list-pay-bar");
    await waitFor(() => expect(getComputedStyle(bar).position).toBe("sticky"));
    // A focus outside the bar: the choice's own radio, as the keyboard leaves it.
    const outside = screen.getByTestId("list-option-PIX-radio");
    expect(bar.contains(outside)).toBe(false);
    await act(async () => HTMLElement.prototype.focus.call(outside));
    await waitFor(() => expect(document.activeElement).toBe(outside));
    const before = scrolled.mock.calls.length;
    await barResized(444);
    await waitFor(() => expect(getComputedStyle(bar).position).toBe("static"));
    expect(scrolled.mock.contexts.slice(before)).not.toContain(outside);
    expect(scrolled.mock.calls.length).toBe(before);
  });
});

/** A tap on a choice: a pointer goes down, then the radio is clicked. */
function tap(testId: string): void {
  const target = screen.getByTestId(`${testId}-radio`);
  fireEvent.pointerDown(target);
  fireEvent.click(target);
}
const cpfInput = (): HTMLInputElement => {
  const field = screen.getByTestId("list-buyer-taxId");
  return field.tagName === "INPUT" ? (field as HTMLInputElement) : (field.querySelector("input") as HTMLInputElement);
};

/** The on-page store with the debit row too (as payment-list-debit draws it). */
function debitStore(): ReturnType<typeof onPageStore> {
  const config = onPageStore();
  return { ...config, chain: config.chain?.map((link) => ({ ...link, debit: true })) };
}

/** The debit card's billing address, as payment-list-debit hands it: the store offers debit only with one. */
const ADDRESS: CheckoutBillingAddress = {
  street: "Av. Brigadeiro Faria Lima",
  number: "1384",
  city: "São Paulo",
  regionCode: "SP",
  postalCode: "01452-002",
};

/** A client that can run the debit card's 3-D Secure, so the store offers the debit row. */
function debitClient() {
  return {
    ...stubClient([]),
    threeDSecureSession: vi.fn(async () => ({
      ok: true as const,
      data: { provider: "stubpay", session: "stub-3ds-session", expiresAt: 1_800_000_000_000, environment: "SANDBOX" as const },
    })),
  };
}

describe("the last scroll after a choice with the bar in the page flow (FUT-7560 R3 U3-1)", () => {
  it.each([
    { name: "Pix chosen again after Cartão", config: onPageStore, client: () => stubClient([]), list: {}, taps: ["list-option-PIX", "list-option-CARD", "list-option-PIX"] },
    { name: "Pix chosen after the debit card", config: debitStore, client: debitClient, list: { billingAddress: ADDRESS }, taps: ["list-option-CARD-DEBIT", "list-option-PIX"] },
  ])("leaves the CPF in view: $name — the row's own reveal comes before it", async ({ config, client, list, taps }) => {
    vi.stubGlobal("ResizeObserver", FakeResizeObserver);
    liveScreen(380, 444); // 320x380: the bar is in the flow
    renderList({ config: config(), client: client(), taxIdOnFile: false, list });
    const bar = await screen.findByTestId("list-pay-bar");
    await waitFor(() => expect(getComputedStyle(bar).position).toBe("static"));
    await screen.findByTestId(`${taps[0]}-radio`);
    taps.forEach(tap);
    await waitFor(() => expect(document.activeElement).toBe(cpfInput()));
    const row = screen.getByTestId("list-option-PIX");
    // The row's reveal runs a frame after the press: once it has, the CPF block is scrolled last.
    await waitFor(() => expect(scrolled.mock.contexts).toContain(row));
    await waitFor(() => {
      const last = scrolled.mock.contexts.at(-1) as Element | undefined;
      expect(last && (last === cpfInput() || last.contains(cpfInput()))).toBe(true);
    });
  });
});

/**
 * FUT-7620 (FUT-7610 R1 U4-1): iOS keeps the focus in a text field when a
 * radio is tapped (jsdom's click does not move it either). With the CPF
 * focused after Pix, a tap on "Cartão de crédito" — which asks for nothing in
 * the bar — must leave the card's row the last thing scrolled: bringing the
 * CPF back after it scrolled the row off the screen.
 */
describe("a choice that asks nothing of the bar, with the CPF still focused (FUT-7620)", () => {
  it("leaves the card's row in view: the CPF is not scrolled back after the row's reveal", async () => {
    vi.stubGlobal("ResizeObserver", FakeResizeObserver);
    liveScreen(380, 444); // 320x380: the bar is in the flow
    renderList({ config: onPageStore(), client: stubClient([]), taxIdOnFile: false });
    const bar = await screen.findByTestId("list-pay-bar");
    await waitFor(() => expect(getComputedStyle(bar).position).toBe("static"));
    await screen.findByTestId("list-option-PIX-radio");
    tap("list-option-PIX");
    await waitFor(() => expect(document.activeElement).toBe(cpfInput()));
    tap("list-option-CARD");
    const row = screen.getByTestId("list-option-CARD");
    await waitFor(() => expect(scrolled.mock.contexts).toContain(row));
    // Whatever re-reveals the row while the bar settles: nothing scrolls the CPF after it.
    await barResized(452);
    await waitFor(() => expect(document.activeElement).toBe(cpfInput()));
    const contexts = scrolled.mock.contexts as Element[];
    const afterRow = contexts.slice(contexts.lastIndexOf(row) + 1);
    expect(afterRow.filter((element) => element === cpfInput() || element.contains(cpfInput()))).toEqual([]);
  });
});

/**
 * Every box measures as `rects` places it (the bar, the focused field, its
 * <label>), else at the top of the screen `box.height` tall; the screen is
 * `viewport` tall.
 */
function placed(viewport: number, rects: Map<Element, { top: number; bottom: number }>): void {
  vi.spyOn(window, "innerHeight", "get").mockImplementation(() => viewport);
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
    const at = rects.get(this) ?? { top: 0, bottom: box.height };
    return { width: 320, height: at.bottom - at.top, top: at.top, left: 0, right: 320, bottom: at.bottom, x: 0, y: at.top, toJSON: () => ({}) } as DOMRect;
  });
}

/** Each scroll answers the scroll margin its element carried while `scrollIntoView` ran on it. */
function recordMargins(): void {
  scrolled.mockImplementation(function (this: HTMLElement) {
    return this.style.scrollMarginBottom;
  });
}

/** The scroll margin `element` carried at its last scroll. */
function lastMarginOf(element: Element): unknown {
  const at = scrolled.mock.contexts.lastIndexOf(element);
  return at < 0 ? undefined : scrolled.mock.results[at]?.value;
}

describe("the field revealed with what is read under it (FUT-7561 R1 U1-1)", () => {
  it("brings the field, its message and the held button into view together when they fit — a landline at 320x568", async () => {
    vi.stubGlobal("ResizeObserver", FakeResizeObserver);
    liveLabels(568, 444, 88); // 78%: the bar sticks; the CPF's <label> before its message
    renderList({ config: onPageStore(), client: stubClient([]), taxIdOnFile: false });
    const bar = await screen.findByTestId("list-pay-bar");
    await waitFor(() => expect(getComputedStyle(bar).position).toBe("sticky"));
    await screen.findByTestId("list-option-PIX-radio");
    tap("list-option-PIX");
    const input = await waitFor(() => cpfInput());
    await act(async () => HTMLElement.prototype.focus.call(input));
    await waitFor(() => expect(document.activeElement).toBe(input));
    const label = input.closest("label");
    if (!label) throw new Error("the CPF's label wraps it");
    // The message drawn under the field (its <label> 88 -> 132 px): the bar is 488 px (86%), its field at the bottom edge.
    placed(568, new Map<Element, { top: number; bottom: number }>([[bar, { top: 330, bottom: 818 }], [input, { top: 528, bottom: 568 }], [label, { top: 480, bottom: 612 }]]));
    recordMargins();
    await barResized(488);
    // The field's own message, typed with the focus in it: the bar keeps its pin (FUT-7528 R2 U3).
    expect(getComputedStyle(bar).position).toBe("sticky");
    await waitFor(() => expect(lastMarginOf(input)).toBe("250px"));
    expect(scrolled.mock.calls.at(-1)?.[0]).toEqual({ block: "nearest" });
    // The margin is the reveal's own: the field keeps none once it is done.
    expect(input.style.scrollMarginBottom).toBe("");
  });

  it("brings the field with its own message when the rest of the bar cannot fit with it — a keyboard open at 320x380", async () => {
    vi.stubGlobal("ResizeObserver", FakeResizeObserver);
    liveScreen(380, 444); // the bar is in the flow
    renderList({ config: onPageStore(), client: stubClient([]), taxIdOnFile: false });
    const bar = await screen.findByTestId("list-pay-bar");
    await waitFor(() => expect(getComputedStyle(bar).position).toBe("static"));
    await screen.findByTestId("list-option-PIX-radio");
    tap("list-option-PIX");
    const input = await waitFor(() => cpfInput());
    await act(async () => HTMLElement.prototype.focus.call(input));
    await waitFor(() => expect(document.activeElement).toBe(input));
    const label = input.closest("label");
    if (!label) throw new Error("the CPF's label wraps it");
    placed(380, new Map<Element, { top: number; bottom: number }>([[bar, { top: 100, bottom: 800 }], [input, { top: 300, bottom: 340 }], [label, { top: 250, bottom: 384 }]]));
    recordMargins();
    await barResized(700);
    await waitFor(() => expect(lastMarginOf(input)).toBe("44px"));
  });
});
