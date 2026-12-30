import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { onADevice } from "./on-a-device";
import { EmailPasswordForm } from "../email-password-form";

const nothing = (): void => undefined;

/** The button is taller than its word: a view on a device starts what it holds at the top. */
describe("the password's show button on a device", () => {
  it("holds its word in the middle of the field", () => {
    onADevice(<EmailPasswordForm callbackUrl="/" onSignedIn={nothing} onForgotPassword={nothing} />);
    const toggle = window.getComputedStyle(screen.getByTestId("login-password-toggle"));
    expect(toggle.minHeight).toBe("40px");
    expect(toggle.flexDirection).toBe("row");
    expect(toggle.alignItems).toBe("center");
    expect(toggle.justifyContent).toBe("center");
  });
});
