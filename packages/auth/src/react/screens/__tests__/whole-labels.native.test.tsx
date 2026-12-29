import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";

import { onADevice } from "./on-a-device";
import { EmailPasswordForm } from "../email-password-form";
import { PT_BR } from "../pt-BR";
import { ResendForDeadLink } from "../resend-verification";

/** On a device a button cuts a long label with "…", unless it is told to break it into lines. */

const nothing = (): void => undefined;

/** How the button's words are drawn: broken into lines, or held on one and cut. */
const wraps = (words: string): string => window.getComputedStyle(screen.getByText(words)).whiteSpace;

describe("a button's label on a narrow device", () => {
  it("is whole on the resend button of an address never confirmed", async () => {
    const user = userEvent.setup();
    onADevice(<EmailPasswordForm callbackUrl="/" onSignedIn={nothing} onForgotPassword={nothing} />, {
      signIn: { ok: false, reason: "email-not-verified" },
    });
    await user.type(screen.getByLabelText(PT_BR.signIn.emailLabel), "ana@example.com");
    await user.type(screen.getByLabelText(PT_BR.signIn.passwordLabel), "segredo1{Enter}");
    await screen.findByTestId("resend-verification");
    expect(wraps(PT_BR.signIn.resend)).toBe("pre-wrap");
  });

  it("is whole on the resend button of a dead link", () => {
    onADevice(<ResendForDeadLink />);
    expect(wraps(PT_BR.signIn.resend)).toBe("pre-wrap");
  });
});
