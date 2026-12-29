import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { UiProvider } from "../../../../provider/UiProvider.native";
import type { InlineLevel } from "../../../../platform/inline-level";
import { PT_BR_DATA_VIEWS_COPY } from "../../../../pt-BR.data-display";
import { createUiTheme } from "../../../../tokens/theme";
import { blend, decomposeColor, getContrastRatio } from "../../../../tokens/color";
import { resolveFieldEdge } from "../../../../tokens/field-edge.core";
import { Box } from "../../../layout/Box/Box.native";
import { BoxForm } from "../../../layout/BoxForm/BoxForm.native";
import { drawnGround } from "../__stories__/drawn-ground";
import { CollapsedSearch, DataViewsCopyProvider, InlineKeyword, SEARCH_DEBOUNCE_MS } from "../data-views-core.native";

/** FUT-7934: the native keyword box and magnifier, on the web's draft and commit rule. */

const copy = PT_BR_DATA_VIEWS_COPY.search;
const theme = createUiTheme();

function withUi(children: ReactNode): React.JSX.Element {
  return (
    <UiProvider>
      <DataViewsCopyProvider copy={PT_BR_DATA_VIEWS_COPY}>{children}</DataViewsCopyProvider>
    </UiProvider>
  );
}

describe("InlineKeyword (native)", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("commits once the typing stops, not on every keystroke", () => {
    const onChange = vi.fn();
    render(withUi(<InlineKeyword value="" onChange={onChange} testId="busca" />));
    const box = screen.getByTestId("busca");
    fireEvent.change(box, { target: { value: "mar" } });
    act(() => vi.advanceTimersByTime(SEARCH_DEBOUNCE_MS - 1));
    expect(onChange).not.toHaveBeenCalled();
    fireEvent.change(box, { target: { value: "maria" } });
    act(() => vi.advanceTimersByTime(SEARCH_DEBOUNCE_MS));
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith("maria");
  });

  it("is named for every column and says what it searches", () => {
    render(withUi(<InlineKeyword value="" onChange={vi.fn()} testId="busca" />));
    const box = screen.getByTestId("busca");
    expect(box).toHaveAttribute("aria-label", copy.allColumnsLabel);
    expect(box).toHaveAttribute("placeholder", copy.placeholder);
  });

  it("shows the X only with a draft, and the X clears it without committing twice", () => {
    const onChange = vi.fn();
    render(withUi(<InlineKeyword value="" onChange={onChange} testId="busca" />));
    expect(screen.queryAllByTestId("busca-clear")).toHaveLength(0);
    fireEvent.change(screen.getByTestId("busca"), { target: { value: "ana" } });
    const clear = screen.getByTestId("busca-clear");
    expect(clear).toHaveAttribute("aria-label", copy.clear);
    fireEvent.click(clear);
    expect(screen.getByTestId("busca")).toHaveValue("");
    expect(screen.queryAllByTestId("busca-clear")).toHaveLength(0);
    act(() => vi.advanceTimersByTime(SEARCH_DEBOUNCE_MS));
    expect(onChange).not.toHaveBeenCalled();
  });

  it("commits at once on the keyboard's search key, with what the field holds", () => {
    const onChange = vi.fn();
    render(withUi(<InlineKeyword value="" onChange={onChange} testId="busca" />));
    const box = screen.getByTestId("busca");
    fireEvent.change(box, { target: { value: "joão" } });
    fireEvent.keyDown(box, { key: "Enter" });
    expect(onChange).toHaveBeenCalledWith("joão");
  });

  it("keeps its Enter from a form around, as on the web", () => {
    const onChange = vi.fn();
    const onSend = vi.fn();
    render(withUi(<BoxForm onSend={onSend}><InlineKeyword value="" onChange={onChange} testId="busca" /></BoxForm>));
    fireEvent.change(screen.getByTestId("busca"), { target: { value: "ana" } });
    fireEvent.keyDown(screen.getByTestId("busca"), { key: "Enter" });
    expect(onChange).toHaveBeenCalledExactlyOnceWith("ana");
    expect(onSend).not.toHaveBeenCalled();
  });

  it("clears on Escape, and hands an empty box's Escape to the bar", () => {
    const onEscape = vi.fn();
    render(withUi(<InlineKeyword value="" onChange={vi.fn()} onEscape={onEscape} testId="busca" />));
    const box = screen.getByTestId("busca");
    fireEvent.change(box, { target: { value: "x" } });
    fireEvent.keyDown(box, { key: "Escape" });
    expect(box).toHaveValue("");
    expect(onEscape).not.toHaveBeenCalled();
    fireEvent.keyDown(box, { key: "Escape" });
    expect(onEscape).toHaveBeenCalledTimes(1);
  });

  it("takes an outside change of the term over its own draft", () => {
    const { rerender } = render(withUi(<InlineKeyword value="ana" onChange={vi.fn()} testId="busca" />));
    fireEvent.change(screen.getByTestId("busca"), { target: { value: "anab" } });
    rerender(withUi(<InlineKeyword value="" onChange={vi.fn()} testId="busca" />));
    expect(screen.getByTestId("busca")).toHaveValue("");
  });

  it("shares a line with what sits beside it", () => {
    expect((InlineKeyword as InlineLevel).inlineLevel).toBe(true);
  });
});

describe("InlineKeyword box (native)", () => {
  /** The box that sizes the field: the nearest ancestor of the input that sets a minimum width. */
  function sizer(): HTMLElement {
    let box = screen.getByTestId("busca").parentElement;
    while (box && !box.style.minWidth) box = box.parentElement;
    if (!box) throw new Error("no sizing box around the keyword field");
    return box;
  }

  it("keeps a toolbar's box between 200 and 384 points, and lets a full-width host take it whole", () => {
    const { unmount } = render(withUi(<InlineKeyword value="" onChange={vi.fn()} testId="busca" />));
    expect(sizer()).toHaveStyle({ minWidth: "200px", maxWidth: "384px" });
    unmount();
    render(withUi(<InlineKeyword value="" onChange={vi.fn()} fill testId="busca" />));
    expect(sizer()).toHaveStyle({ minWidth: "0px", maxWidth: "100%" });
  });

  it("asks for the focus on mount only when told to", () => {
    const focus = vi.spyOn(HTMLElement.prototype, "focus");
    const { unmount } = render(withUi(<InlineKeyword value="" onChange={vi.fn()} testId="busca" />));
    expect(focus.mock.contexts).not.toContain(screen.getByTestId("busca"));
    unmount();
    render(withUi(<InlineKeyword value="" onChange={vi.fn()} autoFocus testId="busca" />));
    expect(focus.mock.contexts).toContain(screen.getByTestId("busca"));
    focus.mockRestore();
  });

  it("grounds the X in the theme's hover while pressed", async () => {
    const hover = boxGround("hover");
    render(withUi(<InlineKeyword value="" onChange={vi.fn()} testId="busca" />));
    fireEvent.change(screen.getByTestId("busca"), { target: { value: "ana" } });
    const clear = screen.getByTestId("busca-clear");
    const face = clear.firstElementChild as HTMLElement;
    expect(face.style.backgroundColor).not.toBe(hover);
    fireEvent.mouseDown(clear);
    await waitFor(() => expect(face.style.backgroundColor).toBe(hover));
  });
});

describe("CollapsedSearch (native)", () => {
  it("opens on press, named and collapsed", () => {
    const onOpen = vi.fn();
    render(withUi(<CollapsedSearch active={false} onOpen={onOpen} testId="busca" />));
    const button = screen.getByTestId("busca-collapsed");
    expect(button).toHaveAttribute("aria-label", copy.open);
    expect(button).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(button);
    expect(onOpen).toHaveBeenCalledTimes(1);
  });

  it("carries the dot only while a search is applied, and draws the field edge at rest", () => {
    const { rerender, container } = render(withUi(<CollapsedSearch active={false} onOpen={vi.fn()} testId="busca" />));
    expect(screen.queryAllByTestId("busca-dot")).toHaveLength(0);
    const square = screen.getByTestId("busca-collapsed").firstElementChild as HTMLElement;
    expect(square.style.borderTopColor || square.style.borderColor).toBe(
      toRgb(resolveFieldEdge(theme.palette.divider, theme.palette.background.paper), container),
    );
    rerender(withUi(<CollapsedSearch active onOpen={vi.fn()} testId="busca" />));
    expect(screen.getByTestId("busca-dot")).toHaveStyle({ position: "absolute", width: "6px", height: "6px" });
    expect((CollapsedSearch as InlineLevel).inlineLevel).toBe(true);
  });

  it.each(["light", "dark"] as const)("goes heavier than its selected ground while an applied magnifier is pressed (%s)", async (mode) => {
    const themed = createUiTheme({ mode });
    const inMode = inTheme(themed);
    // The expected held wash, built here from the theme's own grounds: the text colour at the selected alpha plus half the hover alpha.
    const selected = groundIn(inMode, <Box bg="selected" testID="ground" />);
    const hover = groundIn(inMode, <Box bg="hover" testID="ground" />);
    const heavier = groundIn(inMode, <Box tint={{ color: "text", alpha: alphaOf(selected) + alphaOf(hover) / 2 }} testID="ground" />);
    render(inMode(<CollapsedSearch active onOpen={vi.fn()} testId="busca" />));
    const button = screen.getByTestId("busca-collapsed");
    const square = button.firstElementChild as HTMLElement;
    expect(square.style.backgroundColor).toBe(selected);
    fireEvent.mouseDown(button);
    await waitFor(() => expect(square.style.backgroundColor).toBe(heavier));
    expect(alphaOf(heavier)).toBeGreaterThan(alphaOf(selected));
    fireEvent.mouseUp(button);
    await waitFor(() => expect(square.style.backgroundColor).toBe(selected));
  });

  it.each(["light", "dark"] as const)("goes heavier than its selected ground while an applied magnifier is pressed, keeping its glyph at 3:1 (%s)", async (mode) => {
    const themed = createUiTheme({ mode });
    render(inTheme(themed)(<CollapsedSearch active onOpen={vi.fn()} testId="busca" />));
    const button = screen.getByTestId("busca-collapsed");
    const square = button.firstElementChild as HTMLElement;
    const rest = square.style.backgroundColor;
    fireEvent.mouseDown(button);
    await waitFor(() => expect(alphaOf(square.style.backgroundColor)).toBeGreaterThan(alphaOf(rest)));
    // The held wash flattened onto the paper it sits on, against the primary glyph drawn over it.
    const held = square.style.backgroundColor;
    const onPaper = blend(themed.palette.background.paper, held, alphaOf(held));
    const glyph = square.querySelector("[fill]")?.getAttribute("fill") ?? "";
    // The brand held on the selected wash (FUT-9069): by night it steps off the raw main, so it is read, not pinned.
    expect(glyph).not.toBe("");
    expect(getContrastRatio(glyph, onPaper)).toBeGreaterThanOrEqual(3);
    fireEvent.mouseUp(button);
  });

  it.each(GLYPH_SEEDS)("draws the applied magnifier at 3:1 or more on its selected wash at rest and pressed, %s %s (FUT-9069)", async (mode, primary) => {
    const themed = createUiTheme({ mode, palette: primary === undefined ? undefined : { primary } });
    // The bar's paper, which the magnifier is laid on: the drawn ground is read from here up.
    render(
      inTheme(themed)(
        <Box bg="paper">
          <CollapsedSearch active onOpen={vi.fn()} testId="busca" />
        </Box>,
      ),
    );
    const button = screen.getByTestId("busca-collapsed");
    const rest = magnifierOn(button);
    expect(rest.ground).toBe(drawnGround(button.firstElementChild));
    expect(getContrastRatio(rest.fill, rest.ground)).toBeGreaterThanOrEqual(3);
    // Pressed, the square lays its heavier text tint (0.20 white by night) under the glyph.
    fireEvent.mouseDown(button, { button: 0, buttons: 1 });
    await waitFor(() => expect(magnifierOn(button).ground).not.toBe(rest.ground));
    const pressed = magnifierOn(button);
    expect(getContrastRatio(pressed.fill, pressed.ground)).toBeGreaterThanOrEqual(3);
    fireEvent.mouseUp(button);
  });

  it.each(GLYPH_SEEDS)("leaves the idle magnifier in the muted ink it was, %s %s (FUT-9069)", (mode, primary) => {
    const themed = createUiTheme({ mode, palette: primary === undefined ? undefined : { primary } });
    render(inTheme(themed)(<CollapsedSearch active={false} onOpen={vi.fn()} testId="busca" />));
    expect(magnifierOn(screen.getByTestId("busca-collapsed")).fill).toBe(themed.palette.text.secondary);
  });

  it("grounds the magnifier in the theme's hover while pressed", async () => {
    const hover = boxGround("hover");
    render(withUi(<CollapsedSearch active={false} onOpen={vi.fn()} testId="busca" />));
    const button = screen.getByTestId("busca-collapsed");
    const square = button.firstElementChild as HTMLElement;
    expect(square.style.backgroundColor).not.toBe(hover);
    fireEvent.mouseDown(button);
    await waitFor(() => expect(square.style.backgroundColor).toBe(hover));
  });
});

/**
 * The platform's seeds by day and by night, a blue, and a light brand that no
 * fixed shade of itself can hold, by day and by night: a brand glyph is
 * non-text, so it is held at 3:1 (WCAG 1.4.11) on the ground drawn under it,
 * bare and pressed (FUT-9069).
 */
const GLYPH_SEEDS = [
  ["light", undefined],
  ["dark", undefined],
  ["light", "#3B82F6"],
  ["light", "#FACC15"],
  ["dark", "#FACC15"],
] as const;

/** The fill the magnifier draws, read off its path, and the ground drawn under the glyph. */
function magnifierOn(scope: HTMLElement): { fill: string; ground: string } {
  const icon = within(scope).getByTestId("icon-Search");
  const fill = icon.querySelector("path")?.getAttribute("fill") ?? "";
  return { fill, ground: drawnGround(icon) };
}

/** Wraps a node in the given theme, with the DataViews copy. */
function inTheme(themed: ReturnType<typeof createUiTheme>): (node: ReactNode) => React.JSX.Element {
  return (node) => (
    <UiProvider theme={themed}>
      <DataViewsCopyProvider copy={PT_BR_DATA_VIEWS_COPY}>{node}</DataViewsCopyProvider>
    </UiProvider>
  );
}

/** The ground a reference Box paints in that theme, read and unmounted. */
function groundIn(inMode: (node: ReactNode) => React.JSX.Element, box: React.JSX.Element): string {
  const { unmount } = render(inMode(box));
  const ground = screen.getByTestId("ground").style.backgroundColor;
  unmount();
  return ground;
}

/** The colour as jsdom writes it back, so a theme string compares with an element's style. */
function toRgb(colour: string, scope: HTMLElement): string {
  const probe = document.createElement("i");
  probe.style.color = colour;
  scope.appendChild(probe);
  const written = probe.style.color;
  probe.remove();
  return written;
}

/** The ground a library Box paints for `bg`, read back from the page, so a press compares with the theme's own paint. */
function boxGround(bg: "hover"): string {
  const { unmount } = render(withUi(<Box bg={bg} testID={`ground-${bg}`} />));
  const ground = screen.getByTestId(`ground-${bg}`).style.backgroundColor;
  unmount();
  return ground;
}

/** A colour's alpha, 1 when it carries none. */
function alphaOf(colour: string): number {
  return decomposeColor(colour).values[3] ?? 1;
}
