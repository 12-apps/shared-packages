// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { CLAUDE, connectFlow, connectionTo, copied, COPY, ENDPOINT, PROMPT, saved, stubClipboard } from "./connect.fixtures";

/** The connect flow in a browser, over the pieces of `@12-apps/ui` it draws with. */

beforeEach(() => {
  stubClipboard(() => Promise.resolve());
});

afterEach(() => {
  cleanup();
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

  it("opens the host's page in a new tab, and only then lets the owner go on", async () => {
    render(connectFlow({ initialState: saved("configure", "claude") }));
    const next = screen.getByTestId<HTMLButtonElement>("ai-configure-next");
    const link = screen.getByTestId("ai-host-link-claude");
    expect(next.disabled).toBe(true);
    expect(link.getAttribute("href")).toBe(CLAUDE.link?.url);
    expect(link.getAttribute("target")).toBe("_blank");
    expect(link.getAttribute("rel")).toContain("noopener");

    fireEvent.click(link);
    expect(next.disabled).toBe(false);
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
