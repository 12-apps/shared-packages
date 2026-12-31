import { UiProvider } from "@12-apps/ui/provider";
import { PortalHost } from "@12-apps/ui/utility/Portal";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { Linking } from "react-native";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { connectFlow, connectionTo, copied, COPY, ENDPOINT, hostOf, REFUSED, saved, stubClipboard } from "./connect.fixtures";

/** The connect flow in a React Native app: the native half of `@12-apps/ui`, and the device's own answers. */

const onDevice = (...props: Parameters<typeof connectFlow>) => (
  <UiProvider>
    <PortalHost>{connectFlow(...props)}</PortalHost>
  </UiProvider>
);

beforeEach(() => {
  stubClipboard(() => Promise.resolve());
  // `react-native-web` hands an address of `Linking.openURL` to the window.
  vi.spyOn(window, "open").mockReturnValue(null);
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  Reflect.deleteProperty(navigator, "clipboard");
});

describe("the connect flow on a device", () => {
  it("copies the address and moves on, from the landing to the host's own settings", async () => {
    render(onDevice());
    fireEvent.click(screen.getByTestId("ai-landing-start"));
    fireEvent.click(await screen.findByTestId("ai-host-card-claude"));
    fireEvent.click(await screen.findByTestId("ai-copy-endpoint"));
    expect(await screen.findByTestId("ai-configure-step")).toBeTruthy();
    expect(copied()).toEqual([[ENDPOINT]]);
  });

  it.each([
    ["configure", "claude", "ai-host-link-claude", "https://claude.example/new", "ai-configure-next", "ai-connect-step"],
    ["install", "chatgpt", "ai-install-open", "https://plugins.example/shop", "ai-install-done", "ai-confirm-waiting"],
  ])("opens the page of %s through the system, and only then goes on", async (step, host, link, url, next, after) => {
    render(onDevice({ initialState: saved(step, host) }));
    expect(screen.getByTestId(next).getAttribute("aria-disabled")).toBe("true");
    fireEvent.click(screen.getByTestId(link));
    expect(vi.mocked(window.open).mock.calls.map(([to]) => String(to))).toEqual([url]);
    fireEvent.click(screen.getByTestId(next));
    expect(await screen.findByTestId(after)).toBeTruthy();
  });

  it("hands an app's own address to the system, goes on when no app opens it, and hands over no script", async () => {
    // The spy handles the promise it returns, so a refusal nobody catches would go unseen: watch the promise.
    const refusal = Promise.reject(new Error("no app"));
    const caught = vi.spyOn(refusal, "catch");
    const openURL = vi.spyOn(Linking, "openURL").mockReturnValue(refusal);
    const press = (url: string): void => {
      render(onDevice({ initialState: saved("install", "claude"), hosts: [hostOf("install", url)] }));
      fireEvent.click(screen.getByTestId("ai-install-open"));
      expect(screen.getByTestId("ai-install-done").getAttribute("aria-disabled")).not.toBe("true");
      cleanup();
    };
    press("cursor://assistant/mcp/install");
    expect(openURL.mock.calls).toEqual([["cursor://assistant/mcp/install"]]);
    await expect(caught.mock.results[0]?.value).resolves.toBeUndefined();
    REFUSED.forEach(press);
    expect(openURL).toHaveBeenCalledTimes(1);
  });

  it("writes the numbers of the steps itself, from where the first half stopped", () => {
    render(onDevice({ initialState: saved("connect", "claude") }));
    expect(screen.getByText("4.").parentElement?.textContent).toBe("4.Sign in");
    expect(screen.getByText("5.").parentElement?.textContent).toBe("5.Turn it on");
  });

  it("only waits when the host passed no re-check, and goes on when the connection arrives", () => {
    vi.useFakeTimers();
    const { rerender } = render(onDevice({ initialState: saved("confirm", "claude") }));
    const buttons = screen.getAllByRole("button").map((button) => button.textContent);
    expect(buttons).toContain(COPY.flow.back);
    expect(buttons).not.toContain(COPY.flow.testNow);
    expect(vi.getTimerCount()).toBe(0);
    vi.useRealTimers();
    rerender(onDevice({ initialState: saved("confirm", "claude"), connections: [connectionTo("claude")] }));
    expect(screen.getByRole("button", { name: COPY.flow.finish })).toBeTruthy();
  });

  it("re-checks through the host's own reading of the connections", () => {
    const onRetest = vi.fn();
    render(onDevice({ initialState: saved("confirm", "claude"), onRetest }));
    fireEvent.click(screen.getByTestId("ai-confirm-retest"));
    expect(onRetest).toHaveBeenCalledTimes(1);
  });

  it("asks before it disconnects an assistant, and names it", async () => {
    const onDisconnect = vi.fn().mockResolvedValue(undefined);
    render(
      onDevice({
        initialState: { ...saved("confirm", "claude"), status: "completed" },
        connections: [connectionTo("claude"), connectionTo("chatgpt")],
        onDisconnect,
      }),
    );
    fireEvent.click(screen.getByRole("button", { name: COPY.onboarding.editLabel }));
    fireEvent.click(await screen.findByTestId("ai-status-disconnect-claude"));
    const confirm = await screen.findByTestId("ai-status-disconnect-confirm-claude-confirm-button");
    expect(screen.getByRole("dialog").textContent).toContain("Claude.ai");
    expect(onDisconnect).not.toHaveBeenCalled();
    fireEvent.click(confirm);
    await waitFor(() => expect(onDisconnect).toHaveBeenCalledExactlyOnceWith("claude"));
  });
});
