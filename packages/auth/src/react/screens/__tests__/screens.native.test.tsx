import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { onADevice } from "./on-a-device";
import { EmailPasswordForm } from "../email-password-form";
import { EmailSignupForm } from "../email-signup-form";
import { ForgotPasswordScreen } from "../forgot-password";
import { PT_BR } from "../pt-BR";
import { ResendForDeadLink } from "../resend-verification";
import { ResetPasswordScreen } from "../reset-password";

/**
 * The forms as a React Native app draws them: sent by the button and by the
 * keyboard's return key, with every refusal said to a screen reader.
 */

const nothing = (): void => undefined;
const asked = async (): Promise<void> => undefined;

describe("the sign-in form on a device", () => {
  const form = (onSignedIn = nothing) => (
    <EmailPasswordForm callbackUrl="/conta" onSignedIn={onSignedIn} onForgotPassword={nothing} />
  );

  it("sends with the return key once both fields are filled, and not before", async () => {
    const user = userEvent.setup();
    const onSignedIn = vi.fn();
    const { signInWithPassword } = onADevice(form(onSignedIn));

    await user.type(screen.getByLabelText(PT_BR.signIn.emailLabel), "ana@example.com{Enter}");
    expect(signInWithPassword).not.toHaveBeenCalled();

    await user.type(screen.getByLabelText(PT_BR.signIn.passwordLabel), "segredo1{Enter}");
    await waitFor(() => expect(onSignedIn).toHaveBeenCalledOnce());
    expect(signInWithPassword).toHaveBeenCalledExactlyOnceWith({
      email: "ana@example.com",
      password: "segredo1",
      callbackUrl: "/conta",
    });
  });

  it("says a refusal as an alert, over the page, and closes it", async () => {
    const user = userEvent.setup();
    onADevice(form(), { signIn: { ok: false, reason: "invalid-credentials" } });
    await user.type(screen.getByLabelText(PT_BR.signIn.emailLabel), "ana@example.com");
    await user.type(screen.getByLabelText(PT_BR.signIn.passwordLabel), "errada12");
    await user.click(screen.getByTestId("login-submit"));

    const refusal = await screen.findByRole("alert");
    expect(refusal.textContent).toContain(PT_BR.signIn.failureTitle);
    expect(screen.getByTestId("auth-failure-layer").contains(refusal)).toBe(true);

    await user.click(screen.getByRole("button", { name: PT_BR.dismissFailure }));
    await waitFor(() => expect(document.body.textContent).not.toContain(PT_BR.signIn.failureTitle));
  });

  it("offers the confirmation again to an address that was never confirmed", async () => {
    const user = userEvent.setup();
    const { client } = onADevice(form(), { signIn: { ok: false, reason: "email-not-verified" } });
    await user.type(screen.getByLabelText(PT_BR.signIn.emailLabel), "ana@example.com");
    await user.type(screen.getByLabelText(PT_BR.signIn.passwordLabel), "segredo1{Enter}");

    expect((await screen.findByTestId("auth-failure")).textContent).toContain(PT_BR.signIn.unverifiedTitle);
    await user.click(screen.getByTestId("resend-verification"));
    expect(await screen.findByText(PT_BR.signIn.resentDescription)).toBeTruthy();
    expect(client.resendVerification).toHaveBeenCalledExactlyOnceWith("ana@example.com");
  });
});

describe("the password field on a device", () => {
  it("shows and hides what was typed, and keeps it", async () => {
    const user = userEvent.setup();
    onADevice(<EmailPasswordForm callbackUrl="/" onSignedIn={nothing} onForgotPassword={nothing} />);
    const field = screen.getByLabelText(PT_BR.signIn.passwordLabel);
    await user.type(field, "segredo1");
    expect(field).toMatchObject({ type: "password", value: "segredo1" });

    await user.click(screen.getByRole("button", { name: PT_BR.passwordField.showAria }));
    expect(field).toMatchObject({ type: "text", value: "segredo1" });

    await user.click(screen.getByRole("button", { name: PT_BR.passwordField.hideAria }));
    expect(field).toMatchObject({ type: "password", value: "segredo1" });
  });
});

describe("the sign-up form on a device", () => {
  const form = <EmailSignupForm callbackUrl="/loja" onBeforeSubmit={asked} onSignedIn={nothing} />;

  it("creates the account with the return key and says to check the e-mail", async () => {
    const user = userEvent.setup();
    const signUp = vi.fn(async () => ({ ok: true as const, data: { status: "verification-sent" as const } }));
    onADevice(form, { client: { signUp } });
    await user.type(screen.getByLabelText(PT_BR.signUp.emailLabel), "ana@gmail.com");
    await user.type(screen.getByLabelText(PT_BR.signUp.passwordLabel), "segredo12{Enter}");

    expect((await screen.findByTestId("signup-verification-sent")).textContent).toContain(PT_BR.signUp.sentTitle);
    expect(signUp).toHaveBeenCalledExactlyOnceWith({
      email: "ana@gmail.com",
      password: "segredo12",
      name: undefined,
      callbackUrl: "/loja",
    });
    expect(screen.getByTestId("signup-open-inbox").querySelector("svg, img")).not.toBeNull();
  });

  it("marks a password that breaks its rule once the field is left", async () => {
    const user = userEvent.setup();
    onADevice(form);
    const field = screen.getByLabelText(PT_BR.signUp.passwordLabel);
    await user.type(field, "curta");
    expect(field.getAttribute("aria-invalid")).not.toBe("true");

    await user.click(screen.getByLabelText(PT_BR.signUp.emailLabel));
    await waitFor(() => expect(field.getAttribute("aria-invalid")).toBe("true"));
  });

  it("keeps the field being typed in when the step after it opens", async () => {
    const user = userEvent.setup();
    onADevice(<EmailSignupForm emailFirst callbackUrl="/" onBeforeSubmit={asked} onSignedIn={nothing} />);
    const email = screen.getByLabelText(PT_BR.signUp.emailLabel);
    await user.type(email, "ana@example.com");
    expect(screen.getByLabelText(PT_BR.signUp.passwordLabel)).toBeTruthy();
    await user.keyboard(".br");
    expect(email).toMatchObject({ value: "ana@example.com.br" });
  });
});

describe("the password reset on a device", () => {
  it("asks for the link with the return key, and only with an address", async () => {
    const user = userEvent.setup();
    const { client } = onADevice(<ForgotPasswordScreen onBackToLogin={nothing} />);
    const email = screen.getByLabelText(PT_BR.forgotPassword.emailLabel);
    await user.type(email, "{Enter}");
    expect(client.requestPasswordReset).not.toHaveBeenCalled();

    await user.type(email, "ana@example.com{Enter}");
    expect(await screen.findByTestId("forgot-link-sent")).toBeTruthy();
    expect(client.requestPasswordReset).toHaveBeenCalledExactlyOnceWith("ana@example.com");
  });

  it("sends no pair of passwords that differ, and one that agrees", async () => {
    const user = userEvent.setup();
    const { client } = onADevice(<ResetPasswordScreen token="t1" onDone={nothing} onRequestNewLink={nothing} />);
    await user.type(screen.getByLabelText(PT_BR.resetPassword.newPasswordLabel), "segredo12");
    const again = screen.getByLabelText(PT_BR.resetPassword.confirmationLabel);
    await user.type(again, "segredo1{Enter}");
    expect(await screen.findByText(PT_BR.resetPassword.mismatch)).toBeTruthy();
    expect(client.resetPassword).not.toHaveBeenCalled();

    await user.type(again, "2{Enter}");
    expect(await screen.findByText(PT_BR.resetPassword.doneTitle)).toBeTruthy();
    expect(client.resetPassword).toHaveBeenCalledExactlyOnceWith("t1", "segredo12");
  });

  it("sends a dead confirmation link again with the return key", async () => {
    const user = userEvent.setup();
    const { client } = onADevice(<ResendForDeadLink />);
    await user.type(screen.getByLabelText(PT_BR.signIn.emailLabel), "ana@example.com{Enter}");
    expect(await screen.findByTestId("verify-resent")).toBeTruthy();
    expect(client.resendVerification).toHaveBeenCalledExactlyOnceWith("ana@example.com");
  });
});
