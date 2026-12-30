import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { onADevice } from "./on-a-device";
import { PT_BR } from "../pt-BR";
import { PasswordSecurityCard } from "../security-card";

/** The password card of the account page as a React Native app draws it. */
describe("the password card on a device", () => {
  it("adds a first password with the return key, and says it was added", async () => {
    const user = userEvent.setup();
    const setPassword = vi.fn(async () => ({ ok: true as const, data: null }));
    onADevice(<PasswordSecurityCard />, {
      client: {
        getSecurity: async () => ({ ok: true, data: { enabled: true, hasPassword: false, emailVerified: true } }),
        setPassword,
      },
    });
    await user.type(await screen.findByLabelText(PT_BR.securityCard.newPasswordLabelAdd), "segredo123");
    const again = screen.getByLabelText(PT_BR.securityCard.confirmationLabel);

    await user.type(again, "segredo12{Enter}");
    expect(await screen.findByText(PT_BR.securityCard.mismatch)).toBeTruthy();
    expect(setPassword).not.toHaveBeenCalled();

    await user.type(again, "3{Enter}");
    await waitFor(() => expect(setPassword).toHaveBeenCalledExactlyOnceWith({ password: "segredo123" }));
    expect(await screen.findByText(PT_BR.securityCard.savedTitleAdd)).toBeTruthy();
  });

  it("breaks the label of its button into lines at a large type size", async () => {
    onADevice(<PasswordSecurityCard />, {
      client: { getSecurity: async () => ({ ok: true, data: { enabled: true, hasPassword: true, emailVerified: true } }) },
    });
    expect(getComputedStyle(await screen.findByText(PT_BR.securityCard.submitChange)).whiteSpace).toBe("pre-wrap");
  });
});
