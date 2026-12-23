import { act, fireEvent, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { UiProvider } from "../../../../provider/UiProvider.native";
import type { InlineLevel } from "../../../../platform/inline-level";
import { PT_BR_DATA_VIEWS_COPY } from "../../../../pt-BR.data-display";
import { createUiTheme } from "../../../../tokens/theme";
import { resolveFieldEdge } from "../../../../tokens/field-edge.core";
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
});

/** The colour as jsdom writes it back, so a theme string compares with an element's style. */
function toRgb(colour: string, scope: HTMLElement): string {
  const probe = document.createElement("i");
  probe.style.color = colour;
  scope.appendChild(probe);
  const written = probe.style.color;
  probe.remove();
  return written;
}
