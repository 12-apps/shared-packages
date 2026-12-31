import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { createWebAuthSettings, type EmailAuthSettingsSnapshot } from "../index";
import { PT_BR_SETTINGS } from "../pt-BR";

/** The operator's two switches as a React Native app draws them. */

const snapshot = (enabled: boolean): EmailAuthSettingsSnapshot => ({
  settings: { enabled, requireEmailVerification: false },
  audit: [],
});

describe("the platform settings screen on a device", () => {
  it("names each switch, and saves the one that is pressed", async () => {
    const save = vi.fn(async () => snapshot(true));
    const { page: Screen } = createWebAuthSettings({
      client: { read: async () => snapshot(false), save },
      copy: PT_BR_SETTINGS,
      formatWhen: (iso) => iso,
    });
    render(<Screen />);
    const method = await screen.findByRole("checkbox", { name: PT_BR_SETTINGS.methodLabel });
    expect(screen.getByRole("checkbox", { name: PT_BR_SETTINGS.verificationLabel })).toBeTruthy();
    expect(screen.getByText(PT_BR_SETTINGS.verificationInertNote)).toBeTruthy();

    await userEvent.setup().click(method);
    await waitFor(() => expect(save).toHaveBeenCalledOnce());
    await waitFor(() => expect(screen.queryByText(PT_BR_SETTINGS.verificationInertNote)).toBeNull());
  });

  it("breaks the label of the retry into lines at a large type size", async () => {
    const { page: Screen } = createWebAuthSettings({
      client: { read: () => Promise.reject(new Error("Sem rede")), save: async () => snapshot(true) },
      copy: PT_BR_SETTINGS,
      formatWhen: (iso) => iso,
    });
    render(<Screen />);
    expect(getComputedStyle(await screen.findByText(PT_BR_SETTINGS.retry)).whiteSpace).toBe("pre-wrap");
  });
});
