import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";

import { onADevice } from "./on-a-device";
import { EmailPasswordForm } from "../email-password-form";
import { EmailSignupForm } from "../email-signup-form";
import { PT_BR } from "../pt-BR";
import { ForgotPasswordScreen } from "../forgot-password";
import { ResendForDeadLink } from "../resend-verification";
import { ResetPasswordScreen } from "../reset-password";
import { VerifyEmailScreen } from "../verify-email";

/** At a large type size, or on a narrow device, a button cuts a long label with "…", unless it is told to break it into lines. */

const nothing = (): void => undefined;

/** How the button's words are drawn: broken into lines, or held on one and cut. */
const drawn = (words: string): string => window.getComputedStyle(screen.getByText(words)).whiteSpace;

describe("a button's label on a narrow device", () => {
  it("is whole on the resend button of an address never confirmed", async () => {
    const user = userEvent.setup();
    onADevice(<EmailPasswordForm callbackUrl="/" onSignedIn={nothing} onForgotPassword={nothing} />, {
      signIn: { ok: false, reason: "email-not-verified" },
    });
    await user.type(screen.getByLabelText(PT_BR.signIn.emailLabel), "ana@example.com");
    await user.type(screen.getByLabelText(PT_BR.signIn.passwordLabel), "segredo1{Enter}");
    await screen.findByTestId("resend-verification");
    expect(drawn(PT_BR.signIn.resend)).toBe("pre-wrap");
  });

  it("is whole on the resend button of a dead link", () => {
    onADevice(<ResendForDeadLink />);
    expect(drawn(PT_BR.signIn.resend)).toBe("pre-wrap");
  });

  it("is whole on the way to a forgotten password", () => {
    onADevice(<EmailPasswordForm callbackUrl="/" onSignedIn={nothing} onForgotPassword={nothing} />);
    expect(drawn(PT_BR.signIn.forgotPassword)).toBe("pre-wrap");
  });

  it("is whole on the way back to signing in, before and after the link is sent", async () => {
    const user = userEvent.setup();
    onADevice(<ForgotPasswordScreen onBackToLogin={nothing} />);
    expect(drawn(PT_BR.forgotPassword.backToLogin)).toBe("pre-wrap");
    await user.type(screen.getByLabelText(PT_BR.forgotPassword.emailLabel), "ana@example.com{Enter}");
    await screen.findByTestId("forgot-link-sent");
    expect(drawn(PT_BR.forgotPassword.backToLogin)).toBe("pre-wrap");
  });

  it("is whole on the button that signs in", () => {
    onADevice(<EmailPasswordForm callbackUrl="/" onSignedIn={nothing} onForgotPassword={nothing} />);
    expect(drawn(PT_BR.signIn.submit)).toBe("pre-wrap");
  });

  it("is whole on the button that creates the account", () => {
    onADevice(<EmailSignupForm callbackUrl="/" onBeforeSubmit={async () => {}} onSignedIn={nothing} />);
    expect(drawn(PT_BR.signUp.submit)).toBe("pre-wrap");
  });

  it("is whole on the button that asks for the link", () => {
    onADevice(<ForgotPasswordScreen onBackToLogin={nothing} />);
    expect(drawn(PT_BR.forgotPassword.submit)).toBe("pre-wrap");
  });

  it("is whole on the button that saves the new password", () => {
    onADevice(<ResetPasswordScreen token="t1" onDone={nothing} onRequestNewLink={nothing} />);
    expect(drawn(PT_BR.resetPassword.submit)).toBe("pre-wrap");
  });

  it("is whole on the button that asks for a new link", () => {
    onADevice(<ResetPasswordScreen token={null} onDone={nothing} onRequestNewLink={nothing} />);
    expect(drawn(PT_BR.resetPassword.requestNewLink)).toBe("pre-wrap");
  });

  it("is whole on the way out of a dead confirmation link", async () => {
    onADevice(<VerifyEmailScreen token={null} onContinue={nothing} />);
    await screen.findByTestId("verify-continue");
    expect(drawn(PT_BR.verifyEmail.continueBack)).toBe("pre-wrap");
  });

  it("is whole on the way to the inbox", async () => {
    const user = userEvent.setup();
    const signUp = async () => ({ ok: true as const, data: { status: "verification-sent" as const } });
    onADevice(<EmailSignupForm callbackUrl="/" onBeforeSubmit={async () => {}} onSignedIn={nothing} />, { client: { signUp } });
    await user.type(screen.getByLabelText(PT_BR.signUp.emailLabel), "ana@gmail.com");
    await user.type(screen.getByLabelText(PT_BR.signUp.passwordLabel), "segredo12{Enter}");
    await screen.findByTestId("signup-open-inbox");
    expect(drawn("Abrir o Gmail")).toBe("pre-wrap");
  });
});
