import { PortalHost } from "@12-apps/ui/utility/Portal";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { inScreens, onADevice } from "./on-a-device";
import { EmailPasswordForm } from "../email-password-form";
import { PT_BR } from "../pt-BR";
import { FailureBanner } from "../shared";

/** A refusal on a device: over the whole app, out of the form it answers. */

const nothing = (): void => undefined;
const LAYER = "auth-failure-layer";
const AT_THE_ROOT = "portal-host-layer";

const refusal = <FailureBanner title={PT_BR.signIn.failureTitle} reason="invalid-credentials" onDismiss={nothing} />;

/** Fills the sign-in form and sends it. */
async function signIn(user: ReturnType<typeof userEvent.setup>): Promise<void> {
  await user.type(screen.getByLabelText(PT_BR.signIn.emailLabel), "ana@example.com");
  await user.type(screen.getByLabelText(PT_BR.signIn.passwordLabel), "errada12");
  await user.click(screen.getByTestId("login-submit"));
}

describe("the refusal under a PortalHost", () => {
  const form = (
    <PortalHost>
      <EmailPasswordForm callbackUrl="/" onSignedIn={nothing} onForgotPassword={nothing} />
    </PortalHost>
  );
  const refused = { signIn: { ok: false as const, reason: "invalid-credentials" as const } };

  it("is drawn at the root of the app, out of the form, and announced there", async () => {
    onADevice(form, refused);
    await signIn(userEvent.setup());

    const said = await within(await screen.findByTestId(AT_THE_ROOT)).findByRole("alert");
    expect(said.textContent).toContain(PT_BR.signIn.failureTitle);
    expect(screen.getByTestId(LAYER).contains(said)).toBe(true);
    expect(screen.getByTestId("email-password-form").contains(said)).toBe(false);
  });

  it("is one at a time: a second refusal takes the place of the first", async () => {
    const user = userEvent.setup();
    const { signInWithPassword } = onADevice(form, refused);
    await signIn(user);
    await screen.findByTestId(LAYER);

    await user.click(screen.getByTestId("login-submit"));
    await waitFor(() => expect(signInWithPassword).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(screen.getAllByTestId(LAYER)).toHaveLength(1));
  });

  it("closes from the root, and leaves nothing of itself there", async () => {
    const user = userEvent.setup();
    onADevice(form, refused);
    await signIn(user);
    const root = within(await screen.findByTestId(AT_THE_ROOT));
    await user.click(root.getByRole("button", { name: PT_BR.dismissFailure }));
    await waitFor(() => expect(screen.queryAllByTestId(AT_THE_ROOT)).toHaveLength(0));
  });

  it("leaves with the screen that said it", async () => {
    const { rerender } = render(<PortalHost>{inScreens(refusal)}</PortalHost>);
    expect(screen.getAllByTestId(LAYER)).toHaveLength(1);
    rerender(<PortalHost>{null}</PortalHost>);
    await waitFor(() => expect(screen.queryAllByTestId(LAYER)).toHaveLength(0));
  });

  it("takes no touch outside its own box", () => {
    onADevice(<PortalHost>{refusal}</PortalHost>);
    expect(window.getComputedStyle(screen.getByTestId(AT_THE_ROOT)).pointerEvents).toBe("none");
  });

  it("is no taller than a short window leaves, and scrolls the rest", () => {
    const high = vi.spyOn(document.documentElement, "clientHeight", "get").mockReturnValue(320);
    window.dispatchEvent(new Event("resize"));
    onADevice(<PortalHost>{refusal}</PortalHost>);
    const pane = screen.getByTestId(LAYER).firstElementChild;
    expect(pane?.getAttribute("style")).toContain("max-height: 208px");
    expect(pane?.firstElementChild?.className).toContain("overflowY");
    high.mockRestore();
  });
});

describe("the refusal with no PortalHost", () => {
  it("is drawn in place, and still announced", async () => {
    vi.spyOn(console, "warn").mockImplementation(nothing);
    onADevice(refusal);
    expect(screen.queryAllByTestId(AT_THE_ROOT)).toHaveLength(0);
    expect(screen.getByTestId(LAYER).contains(screen.getByRole("alert"))).toBe(true);
    vi.restoreAllMocks();
  });
});
