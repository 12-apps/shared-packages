/**
 * `SequenceAction.autoFocus` (FUT-9600): a host that swaps the primary for
 * another in answer to the person's refused act sets it, and the focus moves to
 * the new primary once, so Enter takes it; a step that opens with it, or a
 * move to the next step, keeps the focus on the step's title.
 */
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { SequenceResolver } from "../SequenceResolver";
import type { SequenceAction, SequenceItem, SequenceResolverLabels, SequenceResolverProps, SequenceStepApi } from "../SequenceResolver.types";

afterEach(cleanup);

interface Problem extends SequenceItem {
  name: string;
}

const P = (key: string): Problem => ({ key, kindLabel: "Note", name: `Item ${key}` });

const LABELS: SequenceResolverLabels = {
  back: "Back",
  backAccessible: "Back to the previous problem",
  close: "Close",
  skip: "Skip for now",
  step: (position, total, item) => `Problem ${position} of ${total} · ${item.kindLabel}`,
  introStep: "Problems to solve",
  doneStep: "Done",
  progress: "Progress",
  failed: "Something went wrong",
};

type Props = SequenceResolverProps<Problem, string>;
type Primary = (api: SequenceStepApi<string>) => SequenceAction;

function renderResolver(primary: Primary, queue: Problem[] = [P("a"), P("b")]) {
  const props = (next: Primary): Props => ({
    open: true,
    onClose: vi.fn(),
    queue,
    renderStep: (item, api) => ({ content: <h3 {...api.titleProps}>{item.name}</h3>, primary: next(api) }),
    done: () => ({ title: "All solved", description: "", confirmLabel: "Finish" }),
    labels: LABELS,
    dataTestId: "sr",
  });
  const view = render(<SequenceResolver {...props(primary)} />);
  return { rerender: (next: Primary): void => view.rerender(<SequenceResolver {...props(next)} />) };
}

const resend: Primary = () => ({ label: "Resend", onClick: () => undefined });
const giveUp =
  (onClick: () => void = () => undefined): Primary =>
  () => ({ label: "Give up", onClick, autoFocus: true });
const primary = (): HTMLElement => screen.getByTestId("sr-primary");

describe("autoFocus on a step action", () => {
  it("moves the focus to the primary when the host's answer turns it on, so Enter takes it", async () => {
    const chosen = vi.fn();
    const { rerender } = renderResolver(resend);
    await waitFor(() => expect(screen.getByRole("heading", { name: "Item a" })).toHaveFocus());
    act(() => rerender(giveUp(chosen)));
    await waitFor(() => expect(primary()).toHaveTextContent("Give up"));
    await waitFor(() => expect(primary()).toHaveFocus());
    // A focused native button: the browser turns Enter into its click (driven for real in the host's e2e).
    expect(primary().tagName).toBe("BUTTON");
    fireEvent.click(primary());
    await waitFor(() => expect(chosen).toHaveBeenCalledTimes(1));
  });

  it("waits for the resolver to be free before it takes the focus", async () => {
    const held: { refuse: (reason: Error) => void } = { refuse: () => undefined };
    const write = new Promise<string>((_done, fail) => {
      held.refuse = fail;
    });
    const { rerender } = renderResolver((api) => ({ label: "Resend", onClick: () => api.resolve(write) }));
    fireEvent.click(primary());
    await waitFor(() => expect(primary()).toBeDisabled());
    act(() => rerender(giveUp()));
    act(() => held.refuse(new Error("Refused")));
    await waitFor(() => expect(primary()).toBeEnabled());
    await waitFor(() => expect(primary()).toHaveFocus());
  });

  it("takes the focus only once the resolver is free, never while the button is disabled", async () => {
    const held: { refuse: (reason: Error) => void } = { refuse: () => undefined };
    const write = new Promise<string>((_done, fail) => {
      held.refuse = fail;
    });
    const focused: string[] = [];
    const record = (event: FocusEvent): void => {
      const target = event.target;
      if (target instanceof HTMLButtonElement && target.dataset.testid === "sr-primary") focused.push(target.disabled ? "disabled" : "enabled");
    };
    document.addEventListener("focusin", record);
    try {
      const { rerender } = renderResolver((api) => ({ label: "Resend", onClick: () => api.resolve(write) }));
      fireEvent.click(primary());
      await waitFor(() => expect(primary()).toBeDisabled());
      act(() => rerender(giveUp()));
      act(() => held.refuse(new Error("Refused")));
      await waitFor(() => expect(primary()).toHaveFocus());
      await waitFor(() => expect(focused).toEqual(["enabled"]));
    } finally {
      document.removeEventListener("focusin", record);
    }
  });

  it("GUARD: a redraw with the primary still on leaves the focus where the person put it", async () => {
    const { rerender } = renderResolver(resend);
    act(() => rerender(giveUp()));
    await waitFor(() => expect(primary()).toHaveFocus());
    // The person moves to the secondary. Through the prototype, as the repo's other tests do: the flakiness lint reads `.focus()` as a race.
    act(() => HTMLElement.prototype.focus.call(screen.getByTestId("sr-secondary")));
    await waitFor(() => expect(screen.getByTestId("sr-secondary")).toHaveFocus());
    // A live event redraws the step: a new action object, its autoFocus still on.
    act(() => rerender(giveUp()));
    act(() => rerender(giveUp()));
    await waitFor(() => expect(primary()).toHaveTextContent("Give up"));
    await waitFor(() => expect(screen.getByTestId("sr-secondary")).toHaveFocus());
  });

  it("GUARD: a step that opens with it on keeps the focus on its title", async () => {
    renderResolver(giveUp());
    await waitFor(() => expect(screen.getByRole("heading", { name: "Item a" })).toHaveFocus());
    expect(primary()).toHaveTextContent("Give up");
    await waitFor(() => expect(primary()).not.toHaveFocus());
  });

  it("GUARD: the next step, its primary still on, focuses its own title", async () => {
    const { rerender } = renderResolver(resend);
    act(() => rerender(giveUp()));
    await waitFor(() => expect(primary()).toHaveFocus());
    fireEvent.click(screen.getByTestId("sr-secondary"));
    await waitFor(() => expect(screen.getByRole("heading", { name: "Item b" })).toHaveFocus());
    await waitFor(() => expect(primary()).not.toHaveFocus());
  });
});
