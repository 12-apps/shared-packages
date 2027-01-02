/**
 * The pendências button as a React Native app draws it (FUT-7310): the words
 * until the chrome is laid out and wherever it has room, the warning sign and
 * the number where it has not, named by the whole sentence in both. jsdom lays
 * nothing out, so the layout event a device sends is given here.
 */
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { UiProvider } from "@12-apps/ui/provider";

import { FormChrome } from "../form-chrome";
import { PT_BR_DISCOUNTS_WEB_COPY } from "../pt-BR";
import type { Pendencia } from "../step-keys";

const copy = PT_BR_DISCOUNTS_WEB_COPY;
const layout: { notify?: ResizeObserverCallback } = {};

class LayoutObserver {
  constructor(notify: ResizeObserverCallback) {
    layout.notify = notify;
  }
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}

beforeAll(() => vi.stubGlobal("ResizeObserver", LayoutObserver));
afterAll(() => vi.unstubAllGlobals());
afterEach(cleanup);

/** The device lays the chrome out this wide. */
function layOut(width: number): void {
  const chrome = screen.getByTestId("discount-form-chrome");
  Object.defineProperty(chrome, "offsetWidth", { configurable: true, value: width });
  Object.defineProperty(chrome, "offsetHeight", { configurable: true, value: 40 });
  act(() => {
    layout.notify?.([{ target: chrome } as unknown as ResizeObserverEntry], {} as ResizeObserver);
  });
}

const issuesOf = (count: number): Pendencia[] =>
  Array.from({ length: count }, (_, index) => ({ step: 1, key: "name", where: copy.steps.chrome.where.identity, text: `Informe o nome ${index}` }));

function mountChrome(count: number) {
  const onIssue = vi.fn();
  render(<FormChrome copy={copy} editing={false} dirty={false} issues={issuesOf(count)} strip={[]} seeAll={null} onIssue={onIssue} onChip={vi.fn()} />);
  return { onIssue };
}

const button = (): HTMLElement => screen.getByTestId("discount-issues-button");

async function expectForm(text: string, signs: number, sentence: string): Promise<void> {
  await waitFor(() => expect(button().textContent).toBe(text));
  expect(button().querySelectorAll("svg")).toHaveLength(signs);
  expect(screen.getByRole("button", { name: sentence })).toBe(button());
}

describe("the pendências button on a device", () => {
  it.each([
    [1, "1 pendência"],
    [10, "10 pendências"],
  ])("turns into the sign and %i on a phone, and back to the words on a tablet", async (count, sentence) => {
    mountChrome(count);
    await expectForm(sentence, 0, sentence);
    layOut(358);
    await expectForm(String(count), 1, sentence);
    layOut(700);
    await expectForm(sentence, 0, sentence);
  });

  it("opens the list from the sign, and an item answers with itself and closes it", async () => {
    const { onIssue } = mountChrome(10);
    layOut(358);
    await expectForm("10", 1, "10 pendências");

    fireEvent.click(button());
    expect(screen.getAllByTestId("discount-issues-panel")).toHaveLength(1);
    fireEvent.click(screen.getByTestId("discount-issue-2"));
    expect(onIssue).toHaveBeenCalledExactlyOnceWith(issuesOf(10)[2]);
    expect(screen.queryAllByTestId("discount-issues-panel")).toHaveLength(0);
  });

  it.each([
    ["the light theme", { mode: "light" as const }],
    ["the dark theme", { mode: "dark" as const }],
    ["a brand's own orange", { palette: { warning: "#f5a623" } }],
  ])("draws the sign in the very ink of the number, in %s", async (_name, theme) => {
    render(
      <UiProvider theme={theme}>
        <FormChrome copy={copy} editing={false} dirty={false} issues={issuesOf(10)} strip={[]} seeAll={null} onIssue={vi.fn()} onChip={vi.fn()} />
      </UiProvider>,
    );
    layOut(358);
    await expectForm("10", 1, "10 pendências");
    const probe = document.createElement("i");
    probe.style.color = button().querySelector("svg")?.getAttribute("fill") ?? "";
    expect(probe.style.color).toBe(getComputedStyle(screen.getByText("10")).color);
  });
});
