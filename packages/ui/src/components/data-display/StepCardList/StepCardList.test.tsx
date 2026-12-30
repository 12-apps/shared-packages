import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { createTheme, ThemeProvider } from '@mui/material/styles/index.js';
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { StepCardList } from "./StepCardList";
import type { StepCardItem } from "./StepCardList.types";
import { blend, getContrastRatio } from "../../../tokens/color";
import { raisedEdgeColor } from "../../../tokens/raised-paper.core";

const reveal = vi.hoisted(() => ({ followBlock: vi.fn(() => vi.fn()) }));
vi.mock("../../../utils/reveal-block", async (original) => ({
  ...(await original<typeof import("../../../utils/reveal-block")>()),
  followBlock: reveal.followBlock,
}));

function items(overrides: Partial<Record<string, Partial<StepCardItem>>> = {}): StepCardItem[] {
  const base: StepCardItem[] = [
    { id: "kind", title: "What it is", state: "done", answer: "Flour", detail: "Dry goods", onChange: vi.fn(), changeLabel: "Edit" },
    { id: "amount", title: "How much", state: "current", children: <input aria-label="amount" /> },
    { id: "price", title: "Price", state: "todo" },
  ];
  return base.map((item) => ({ ...item, ...overrides[item.id] }));
}

beforeEach(() => reveal.followBlock.mockClear());
afterEach(() => vi.restoreAllMocks());

describe("StepCardList states", () => {
  it("is an ordered list with one item per step, each tagged with its state", () => {
    render(<StepCardList items={items()} />);
    const list = screen.getByTestId("step-card-list");
    expect(list.tagName).toBe("OL");
    const states = [...list.querySelectorAll(":scope > li")].map((li) => li.getAttribute("data-state"));
    expect(states).toEqual(["done", "current", "todo"]);
  });

  it("marks only the current item with aria-current=step", () => {
    render(<StepCardList items={items()} />);
    const marked = screen.getByTestId("step-card-list").querySelectorAll('[aria-current="step"]');
    expect(marked).toHaveLength(1);
    expect(marked[0]).toBe(screen.getByTestId("step-card-list-amount"));
  });

  it("draws the face on the current card only", async () => {
    render(
      <StepCardList
        items={items({ kind: { children: <p>done face</p> }, price: { children: <p>todo face</p> } })}
      />,
    );
    expect(screen.getByLabelText("amount")).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByText("todo face")).toBeNull());
    // A done card does not draw a face either.
    await waitFor(() => expect(screen.queryByText("done face")).toBeNull());
  });

  it("names the current step with a heading and a todo step with its title", () => {
    render(<StepCardList items={items()} />);
    expect(screen.getByRole("heading", { level: 2, name: "How much" })).toBeInTheDocument();
    expect(screen.getByText("Price")).toBeInTheDocument();
  });

  it("takes the heading level from the caller", () => {
    render(<StepCardList items={items()} headingLevel={3} />);
    expect(screen.getByRole("heading", { level: 3, name: "How much" })).toBeInTheDocument();
  });
});

describe("the done card", () => {
  it("is ONE type=button holding the caption, the bold answer, the muted line and the change word", () => {
    const list = items();
    render(<StepCardList items={list} />);
    const button = screen.getByTestId("step-card-list-kind-change");
    expect(button.tagName).toBe("BUTTON");
    expect(button).toHaveAttribute("type", "button");
    expect(button).toHaveTextContent("1 · What it is");
    expect(button).toHaveTextContent("Flour");
    expect(button).toHaveTextContent("Dry goods");
    expect(button).toHaveTextContent("Edit");
    expect(screen.getAllByRole("button")).toHaveLength(1);
    fireEvent.click(button);
    expect(list[0]?.onChange).toHaveBeenCalledTimes(1);
  });

  it("uses the caller's caption instead of the default", () => {
    render(<StepCardList items={items({ kind: { caption: "Step one" } })} />);
    expect(screen.getByTestId("step-card-list-kind-change")).toHaveTextContent("Step one");
    expect(screen.getByTestId("step-card-list-kind-change")).not.toHaveTextContent("1 · What it is");
  });

  it("has no default copy: without a changeLabel no change word is drawn", async () => {
    render(<StepCardList items={items({ kind: { changeLabel: undefined } })} />);
    await waitFor(() => expect(screen.queryByTestId("step-card-list-kind-change-label")).toBeNull());
    expect(screen.getByTestId("step-card-list-kind-change")).not.toHaveTextContent(/Alterar|Change|Edit/);
  });

  it("takes the accessible name from changeAriaLabel when given", () => {
    render(<StepCardList items={items({ kind: { changeAriaLabel: "Edit what it is" } })} />);
    expect(screen.getByRole("button", { name: "Edit what it is" })).toBeInTheDocument();
  });

  it("is plain content, not a button, without onChange", async () => {
    render(<StepCardList items={items({ kind: { onChange: undefined } })} />);
    await waitFor(() => expect(screen.queryByRole("button")).toBeNull());
    expect(screen.getByTestId("step-card-list-kind")).toHaveTextContent("Flour");
  });
});

describe("done with error", () => {
  it("shows the error text and describes the button with it", () => {
    render(<StepCardList items={items({ kind: { state: "error", error: "Pick a kind" } })} />);
    const button = screen.getByTestId("step-card-list-kind-change");
    expect(screen.getByTestId("step-card-list-kind")).toHaveAttribute("data-state", "error");
    expect(button).toHaveAccessibleDescription("Pick a kind");
    expect(screen.getByTestId("step-card-list-kind-error")).toHaveTextContent("Pick a kind");
    // Still the one button that reopens the step.
    expect(screen.getAllByRole("button")).toHaveLength(1);
  });

  it("draws the outlined error marker with the step NUMBER, and keeps the card edge neutral", () => {
    render(<StepCardList items={items({ kind: { state: "error", error: "Pick a kind" } })} />);
    const marker = screen.getByTestId("step-card-list-kind").querySelector("[data-marker]");
    expect(marker).toHaveAttribute("data-marker", "invalid");
    expect(marker).toHaveTextContent("1");
    expect(marker?.querySelector("svg")).toBeNull();
  });

  it("keeps the error text out of the button's name when it is the description", () => {
    render(<StepCardList items={items({ kind: { state: "error", error: "Pick a kind" } })} />);
    const button = screen.getByTestId("step-card-list-kind-change");
    expect(button).toHaveAccessibleName(expect.not.stringContaining("Pick a kind"));
    expect(button).toHaveAccessibleDescription("Pick a kind");
  });

  it("describes each button with its OWN error when two lists share a page", () => {
    render(
      <>
        <StepCardList dataTestId="a" items={items({ kind: { state: "error", error: "Error of A" } })} />
        <StepCardList dataTestId="b" items={items({ kind: { state: "error", error: "Error of B" } })} />
      </>,
    );
    expect(screen.getByTestId("a-kind-change")).toHaveAccessibleDescription("Error of A");
    expect(screen.getByTestId("b-kind-change")).toHaveAccessibleDescription("Error of B");
    const ids = [screen.getByTestId("a-kind-error").id, screen.getByTestId("b-kind-error").id];
    expect(new Set(ids).size).toBe(2);
  });

  it("has no description when there is no error text", () => {
    render(<StepCardList items={items({ kind: { state: "error" } })} />);
    expect(screen.getByTestId("step-card-list-kind-change")).not.toHaveAttribute("aria-describedby");
  });
});

describe("review round 2", () => {
  it("leaves the error readable when the card has no button to describe", () => {
    render(<StepCardList items={[{ id: "kind", title: "Kind", state: "error", answer: "Flour", error: "Pick a kind" }]} />);
    expect(screen.getByTestId("step-card-list-kind-error")).not.toHaveAttribute("aria-hidden", "true");
  });

  it("keeps the red marker on an error step under allOpen", () => {
    render(<StepCardList allOpen items={[{ id: "kind", title: "Kind", state: "error", error: "Pick a kind" }]} />);
    expect(screen.getByTestId("step-card-list-kind").querySelector("[data-marker]")).toHaveAttribute("data-marker", "invalid");
  });
});

describe("the current card, once invalid", () => {
  it("draws the same outlined error marker with its number", () => {
    render(<StepCardList items={items({ amount: { invalid: true } })} />);
    const marker = screen.getByTestId("step-card-list-amount").querySelector("[data-marker]");
    expect(marker).toHaveAttribute("data-marker", "invalid");
    expect(marker).toHaveTextContent("2");
  });

  it("draws the ordinary current marker when valid", () => {
    render(<StepCardList items={items()} />);
    expect(screen.getByTestId("step-card-list-amount").querySelector("[data-marker]")).toHaveAttribute("data-marker", "current");
  });
});

describe("allOpen", () => {
  function everyStepHasAFace(): StepCardItem[] {
    return items({ kind: { children: <p>kind face</p> }, price: { children: <p>price face</p> } });
  }

  it("draws every step's heading and face, with no aria-current", async () => {
    render(<StepCardList items={everyStepHasAFace()} allOpen />);
    expect(screen.getAllByRole("heading")).toHaveLength(3);
    expect(screen.getByText("kind face")).toBeInTheDocument();
    expect(screen.getByText("price face")).toBeInTheDocument();
    await waitFor(() => expect(screen.getByTestId("step-card-list").querySelector("[aria-current]")).toBeNull());
  });

  it("moves no focus and reveals nothing when the list switches to all-open", async () => {
    const { rerender } = render(<StepCardList items={everyStepHasAFace()} />);
    rerender(<StepCardList items={everyStepHasAFace()} allOpen />);
    await waitFor(() => expect(document.body).toHaveFocus());
    expect(reveal.followBlock).not.toHaveBeenCalled();
  });

  it("restores the states, and the current step's aria-current, when switched back", () => {
    const { rerender } = render(<StepCardList items={items()} allOpen />);
    rerender(<StepCardList items={items()} />);
    expect(screen.getByTestId("step-card-list-amount")).toHaveAttribute("aria-current", "step");
    expect(screen.getByTestId("step-card-list-kind")).toHaveAttribute("data-state", "done");
  });
});

describe("heading focus and reveal on arrival", () => {
  it("leaves focus alone on the first draw", async () => {
    render(<StepCardList items={items()} />);
    await waitFor(() => expect(document.body).toHaveFocus());
    expect(reveal.followBlock).not.toHaveBeenCalled();
  });

  it("focuses the first current heading on mount when focusOnMount is set", async () => {
    render(<StepCardList items={items()} focusOnMount />);
    await waitFor(() => expect(screen.getByRole("heading", { name: "How much" })).toHaveFocus());
    expect(reveal.followBlock).toHaveBeenCalledTimes(1);
  });

  it("focuses the new current heading and reveals it when the step changes", async () => {
    const { rerender } = render(<StepCardList items={items()} reveal={{ bottomInset: 80 }} />);
    rerender(
      <StepCardList
        items={items({ amount: { state: "done", answer: "2 kg" }, price: { state: "current" } })}
        reveal={{ bottomInset: 80 }}
      />,
    );
    await waitFor(() => expect(screen.getByRole("heading", { name: "Price" })).toHaveFocus());
    expect(reveal.followBlock).toHaveBeenCalledTimes(1);
    // The target is the whole card (the <li>), so its bottom edge clears a sticky bar.
    expect(reveal.followBlock).toHaveBeenCalledWith(
      screen.getByTestId("step-card-list-price"),
      expect.objectContaining({ bottomInset: 80 }),
    );
  });

  it("does not steal focus again on an unrelated re-render", async () => {
    const { rerender } = render(<StepCardList items={items()} />);
    rerender(
      <StepCardList items={items({ amount: { state: "done" }, price: { state: "current" } })} />,
    );
    // The visitor moves on from the heading; a plain re-render must not pull focus back.
    const heading = screen.getByRole("heading", { name: "Price" });
    await act(async () => {
      await heading.blur();
    });
    rerender(
      <StepCardList items={items({ amount: { state: "done" }, price: { state: "current" } })} />,
    );
    await waitFor(() => expect(document.body).toHaveFocus());
    expect(reveal.followBlock).toHaveBeenCalledTimes(1);
  });

  it("focuses but does not scroll when reveal is false", async () => {
    const { rerender } = render(<StepCardList items={items()} reveal={false} />);
    rerender(
      <StepCardList items={items({ amount: { state: "done" }, price: { state: "current" } })} reveal={false} />,
    );
    await waitFor(() => expect(screen.getByRole("heading", { name: "Price" })).toHaveFocus());
    expect(reveal.followBlock).not.toHaveBeenCalled();
  });

  it("focuses WITH scrolling when reveal is false, so the heading is brought into view", () => {
    const focus = vi.spyOn(HTMLElement.prototype, "focus");
    const { rerender } = render(<StepCardList items={items()} reveal={false} />);
    rerender(
      <StepCardList items={items({ amount: { state: "done" }, price: { state: "current" } })} reveal={false} />,
    );
    expect(focus).toHaveBeenLastCalledWith(undefined);
  });

  it("reopens a done step: Change makes it current and focuses its heading", async () => {
    const { rerender } = render(<StepCardList items={items()} />);
    rerender(
      <StepCardList items={items({ kind: { state: "current" }, amount: { state: "todo" } })} />,
    );
    await waitFor(() => expect(screen.getByRole("heading", { name: "What it is" })).toHaveFocus());
  });
});

describe("a waiting step's name", () => {
  it("reads in the page's own ink, not the secondary one, on its tinted card (FUT-6383)", () => {
    render(
      <ThemeProvider theme={createTheme()}>
        <StepCardList items={items()} />
      </ThemeProvider>,
    );
    // `text.secondary` on `action.hover` measured 4.35:1 in the admin's light theme.
    expect(getComputedStyle(screen.getByText("Price")).color).toBe(createTheme().palette.text.primary);
  });
});

describe("inks that clear 4.5:1 on the card's hover wash (FUT-6400)", () => {
  const themed = (mode: "light" | "dark") => createTheme({ palette: { mode } });
  const inkOf = (element: Element): string => window.getComputedStyle(element).color;
  /** The ink a colour resolves to, read off a probe in the test's own render container, which cleanup removes. */
  const inkOfColour = (colour: string, container: HTMLElement): string => {
    const probe = document.createElement("span");
    probe.style.color = colour;
    container.append(probe);
    return inkOf(probe);
  };

  it.each(["light", "dark"] as const)("draws the todo marker's digit in the page ink in %s mode", (mode) => {
    const theme = themed(mode);
    const { container } = render(
      <ThemeProvider theme={theme}>
        <StepCardList items={items()} />
      </ThemeProvider>,
    );
    const marker = document.querySelector('[data-state="todo"] [data-marker]') as Element;
    expect(marker).not.toBeNull();
    // The token, not text.secondary: the digit sits on `action.hover`.
    expect(inkOf(marker)).toBe(inkOfColour(theme.palette.text.primary, container));
  });

  it.each(["light", "dark"] as const)("tints a waiting card out to the edge of its border in %s mode", (mode) => {
    const theme = themed(mode);
    const { container } = render(
      <ThemeProvider theme={theme}>
        <StepCardList items={items()} />
      </ThemeProvider>,
    );
    const card = container.querySelector('[data-state="todo"]') as HTMLElement;
    const row = (card.querySelector("[data-marker]") as Element).parentElement as HTMLElement;
    const drawn = window.getComputedStyle(row);
    expect(drawn.backgroundColor).toBe(theme.palette.action.hover.replace(/,\s*/g, ", "));
    // One px over the card's own border, whose dashes then sit on the tint and not on the bare paper.
    expect(parseFloat(drawn.marginTop)).toBeLessThan(0);
    expect(parseFloat(drawn.marginLeft)).toBeLessThan(0);
    // The shorthand: jsdom does not spread `inherit` over the corners.
    expect(drawn.borderRadius).toBe("inherit");
  });

  it("draws the change word in primary.dark in light mode", () => {
    const theme = themed("light");
    const { container } = render(
      <ThemeProvider theme={theme}>
        <StepCardList items={items()} />
      </ThemeProvider>,
    );
    expect(inkOf(screen.getByText("Edit"))).toBe(inkOfColour(theme.palette.primary.dark, container));
  });

  it("holds the change word at 4.5:1 on the hovered card at night, a step of the primary", () => {
    const theme = themed("dark");
    render(
      <ThemeProvider theme={theme}>
        <StepCardList items={items()} />
      </ThemeProvider>,
    );
    const ink = inkOf(screen.getByText("Edit"));
    const hovered = blend(theme.palette.background.paper, theme.palette.common.white, theme.palette.action.hoverOpacity);
    expect(getContrastRatio(ink, hovered)).toBeGreaterThanOrEqual(4.5);
    expect(ink).not.toBe(inkOf(document.querySelector('[data-state="todo"] [data-marker]') as Element));
  });

  it("holds a declared 7 on the paper MUI lightens by night, at rest and hovered", () => {
    const theme = { ...createTheme({ palette: { mode: "dark", primary: { main: "#6366f1" } } }), contrast: { text: 7 } };
    render(
      <ThemeProvider theme={theme}>
        <StepCardList items={items()} />
      </ThemeProvider>,
    );
    const { background, common, action } = theme.palette;
    const lifted = raisedEdgeColor(background.paper, 1);
    for (const ground of [lifted, blend(lifted, common.white, action.hoverOpacity)]) {
      expect(getContrastRatio(inkOf(screen.getByText("Edit")), ground)).toBeGreaterThanOrEqual(7);
    }
  });
});
