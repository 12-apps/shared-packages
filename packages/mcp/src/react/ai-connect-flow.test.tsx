// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { connectFlow, connectionTo, copied, COPY, ENDPOINT, hostOf, PROMPT, REFUSED, saved, stubClipboard } from "./connect.fixtures";

/** The connect flow in a browser, over the pieces of `@12-apps/ui` it draws with. */

beforeEach(() => {
  stubClipboard(() => Promise.resolve());
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  Reflect.deleteProperty(navigator, "clipboard");
});

describe("the connect flow in a browser", () => {
  it("copies the address and moves on, from the landing to the host's own settings", async () => {
    render(connectFlow());
    fireEvent.click(screen.getByTestId("ai-landing-start"));
    fireEvent.click(await screen.findByTestId("ai-host-card-claude"));
    fireEvent.click(await screen.findByTestId("ai-copy-endpoint"));

    expect(await screen.findByTestId("ai-configure-step")).toBeTruthy();
    expect(copied()).toEqual([[ENDPOINT]]);
  });

  it.each([
    ["configure", "ai-host-link-claude", "ai-configure-next", "https://claude.example/new"],
    ["enable", "ai-stage-link-enable", "ai-stage-next-enable", "https://chat.example/settings"],
    ["install", "ai-install-open", "ai-install-done", "https://plugins.example/shop"],
    ["install", "ai-install-open", "ai-install-done", "cursor://assistant/mcp/install"],
  ])("opens the page of %s in a new tab by click, Enter and Space (%s), and only then goes on", async (step, button, nextButton, url) => {
    const user = userEvent.setup();
    for (const press of ["click", "{Enter}", " "]) {
      const open = vi.spyOn(window, "open").mockReturnValue(null);
      render(connectFlow({ initialState: saved(step, "claude"), hosts: [hostOf(step, url)] }));
      const next = screen.getByTestId<HTMLButtonElement>(nextButton);
      const link = screen.getByTestId(button);
      expect(next.disabled).toBe(true);
      if (press === "click") await user.click(link);
      else {
        for (let tabs = 0; tabs < 30 && document.activeElement !== link; tabs += 1) await user.tab();
        await user.keyboard(press);
      }
      expect(open.mock.calls, press).toEqual([[url, "_blank", "noopener,noreferrer"]]);
      expect(next.disabled, press).toBe(false);
      open.mockRestore();
      cleanup();
    }
  });

  it.each(REFUSED)("opens nothing for %j, and still lets the owner go on", (url) => {
    const open = vi.spyOn(window, "open").mockReturnValue(null);
    render(connectFlow({ initialState: saved("install", "claude"), hosts: [hostOf("install", url)] }));
    fireEvent.click(screen.getByTestId("ai-install-open"));
    expect(open).not.toHaveBeenCalled();
    expect(screen.getByTestId<HTMLButtonElement>("ai-install-done").disabled).toBe(false);
  });

  it("numbers the second half of the steps from where the first stopped", () => {
    render(connectFlow({ initialState: saved("connect", "claude") }));
    const list = within(screen.getByTestId("ai-connect-step")).getByRole("list");
    expect(list.getAttribute("start")).toBe("4");
    expect(within(list).getAllByRole("listitem").map((item) => item.textContent)).toEqual(["Sign in", "Turn it on"]);
  });

  it("copies the message, and says so on the button", () => {
    render(connectFlow({ initialState: saved("install", "chatgpt") }));
    const copy = screen.getByTestId("ai-copy-prompt");
    expect(copy.textContent).toBe(COPY.flow.copyMessage);
    fireEvent.click(copy);
    expect(copy.textContent).toBe(COPY.flow.copied);
    expect(copied()).toEqual([[PROMPT]]);
  });

  it("goes on without a clipboard to write to", async () => {
    stubClipboard(() => Promise.reject(new Error("broken")));
    render(connectFlow({ initialState: saved("copy", "claude") }));
    fireEvent.click(screen.getByTestId("ai-copy-endpoint"));
    expect(await screen.findByTestId("ai-configure-step")).toBeTruthy();
  });

  it("offers the re-check to a host that passed none", () => {
    render(connectFlow({ initialState: saved("confirm", "claude") }));
    expect(screen.getByTestId("ai-confirm-retest").textContent).toBe(COPY.flow.testNow);
  });

  it("finishes once the assistant is connected, and shows it on the board", async () => {
    const page = connectFlow({ initialState: saved("confirm", "claude"), onRetest: vi.fn() });
    const { rerender } = render(page);
    expect(screen.getByTestId("ai-confirm-waiting")).toBeTruthy();
    rerender(connectFlow({ initialState: saved("confirm", "claude"), connections: [connectionTo("claude")] }));
    fireEvent.click(screen.getByRole("button", { name: COPY.flow.finish }));
    fireEvent.click(await screen.findByRole("button", { name: COPY.onboarding.editLabel }));
    expect((await screen.findByTestId("ai-status-claude")).getAttribute("data-connected")).toBe("true");
    expect(screen.getByTestId("ai-status-chatgpt").getAttribute("data-connected")).toBe("false");
  });
});
