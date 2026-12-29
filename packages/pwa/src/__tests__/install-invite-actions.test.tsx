/** The invite's buttons and its pointer: what each one does when it is pressed. */
import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { PT_BR_PWA_MESSAGES } from "../pt-BR";
import { InstallInvite, type InstallInviteProps } from "../react/install-invite";

const IPHONE =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1";
const DESKTOP =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0 Safari/537.36";
const ANDROID =
  "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0 Mobile Safari/537.36";

const on = (userAgent: string): void => {
  vi.spyOn(navigator, "userAgent", "get").mockReturnValue(userAgent);
};

const invite = (props: Partial<InstallInviteProps> = {}) =>
  render(<InstallInvite what="FutureDrink" messages={PT_BR_PWA_MESSAGES} enabled {...props} />);

/** Chromium hands its prompt over; `userChoice` settles when the test says so. */
function offerPrompt() {
  const prompt = vi.fn(() => Promise.resolve());
  const choose = vi.fn();
  const userChoice = new Promise((resolve) => choose.mockImplementation(resolve));
  fireEvent(window, Object.assign(new Event("beforeinstallprompt"), { prompt, userChoice }));
  return { prompt, choose };
}

const press = (name: string): boolean => fireEvent.click(screen.getByRole("button", { name }));
const buttons = (): boolean[] => screen.getAllByRole<HTMLButtonElement>("button").map((button) => button.disabled);

beforeEach(() => {
  window.sessionStorage.clear();
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: query.includes("pointer: coarse") && navigator.userAgent !== DESKTOP,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  }));
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("the iOS instruction", () => {
  it("points at the share control only when it is anchored over it, and never aloud", () => {
    on(IPHONE);
    const { unmount } = invite();
    expect(screen.getByText("▼").getAttribute("aria-hidden")).toBe("true");
    unmount();
    invite({ placement: "inline" });
    expect(screen.getByTestId("install-invite-ios").textContent).not.toContain("▼");
  });

  it("is held level with a dialog, over the app's own bars, and its room is outside its box", () => {
    on(IPHONE);
    // What the browser is handed: jsdom drops a `calc()` over `env()` from the style it keeps.
    const room = vi.spyOn(CSSStyleDeclaration.prototype, "marginBottom", "set");
    invite();
    const layer = screen.getByTestId("install-invite-ios");
    expect(getComputedStyle(layer).position).toBe("fixed");
    expect(getComputedStyle(layer).zIndex).toBe("1300");
    // Room inside the box would take the taps meant for the page beside the card.
    expect(room).toHaveBeenCalledWith("calc(12px + env(safe-area-inset-bottom, 0px))");
  });

  it("goes away when it is dismissed", () => {
    on(IPHONE);
    const { container } = invite();
    press("Agora não");
    expect(container.innerHTML).toBe("");
  });
});

describe("the one-tap prompt", () => {
  it.each([
    [ANDROID, "Instale FutureDrink no seu celular para pedir mais rápido da próxima vez."],
    [DESKTOP, "Instale FutureDrink neste computador para pedir mais rápido da próxima vez."],
  ])("names the device it is on", (userAgent, sentence) => {
    on(userAgent);
    invite();
    offerPrompt();
    expect(screen.getByText(sentence)).toBeTruthy();
  });

  it("lets its two buttons wrap: a large text on a narrow phone does not fit them in one row", () => {
    on(ANDROID);
    invite();
    offerPrompt();
    const row = screen.getByTestId("install-invite-accept").parentElement;
    expect(row).toBe(screen.getByTestId("install-invite-dismiss").parentElement);
    expect(row && getComputedStyle(row).flexWrap).toBe("wrap");
  });

  it("opens the browser's prompt, and holds both buttons until it is answered", async () => {
    on(ANDROID);
    const { container } = invite();
    const { prompt, choose } = offerPrompt();
    expect(buttons()).toEqual([false, false]);

    press("Instalar app");
    expect(prompt).toHaveBeenCalledTimes(1);
    expect(buttons()).toEqual([true, true]);

    await act(async () => choose({ outcome: "accepted" }));
    expect(container.innerHTML).toBe("");
  });

  it("goes away when it is dismissed, without opening the prompt", () => {
    on(ANDROID);
    const { container } = invite();
    const { prompt } = offerPrompt();
    press("Agora não");
    expect(container.innerHTML).toBe("");
    expect(prompt).not.toHaveBeenCalled();
  });
});
