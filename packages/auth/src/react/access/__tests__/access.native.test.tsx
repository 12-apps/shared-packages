import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { Text } from "@12-apps/ui/typography/Text";

import { AccessGate } from "../async-gate";
import { AccessCard } from "../card";
import { CheckEmailPanel } from "../check-email";
import { PT_BR_ACCESS } from "../pt-BR";

/** The pieces of the access flow as a React Native app draws them. */
describe("the access pieces on a device", () => {
  it("draws the store's mark on the store's colour, with the title and the footer", () => {
    render(
      <AccessCard brand={{ name: "Padaria Sol", initials: "PS", color: "rgb(180, 40, 40)" }} title="Entrar" footer={<Text>Continuar</Text>}>
        <Text>formulário</Text>
      </AccessCard>,
    );
    const mark = screen.getByTestId("access-brand-initials");
    expect(mark.textContent).toBe("PS");
    const painted = [mark, ...mark.querySelectorAll("*")].map((part) => window.getComputedStyle(part).backgroundColor);
    expect(painted).toContain("rgb(180, 40, 40)");
    expect(screen.getByRole("heading", { name: "Entrar" })).toBeTruthy();
    expect(screen.getByTestId("access-footer").textContent).toBe("Continuar");
  });

  it("offers the retry of a screen that failed to load", async () => {
    const onRetry = vi.fn();
    const { states } = PT_BR_ACCESS;
    render(
      <AccessGate retryLabel={states.retry} errorTitle={states.errorTitle} error="Sem rede" onRetry={onRetry}>
        <Text>nunca</Text>
      </AccessGate>,
    );
    await userEvent.setup().click(screen.getByRole("button", { name: states.retry }));
    expect(onRetry).toHaveBeenCalledOnce();
    await waitFor(() => expect(screen.queryByText("nunca")).toBeNull());
  });

  it("keeps both ways on beside the notice of a refused resend", async () => {
    const user = userEvent.setup();
    const copy = PT_BR_ACCESS.checkEmail;
    const onResend = vi.fn();
    const onChangeEmail = vi.fn();
    render(<CheckEmailPanel email="ana@example.com" copy={copy} onResend={onResend} onChangeEmail={onChangeEmail} notice="Aguarde um pouco." />);
    expect(screen.getByText("Aguarde um pouco.")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: copy.resend }));
    await user.click(screen.getByRole("button", { name: copy.changeEmail }));
    expect(onResend).toHaveBeenCalledOnce();
    expect(onChangeEmail).toHaveBeenCalledOnce();
  });

  it("breaks both labels into lines at a large type size", () => {
    const copy = PT_BR_ACCESS.checkEmail;
    render(<CheckEmailPanel email="ana@example.com" copy={copy} onResend={vi.fn()} onChangeEmail={vi.fn()} />);
    const drawn = [copy.resend, copy.changeEmail].map((words) => getComputedStyle(screen.getByText(words)).whiteSpace);
    expect(drawn).toEqual(["pre-wrap", "pre-wrap"]);
  });
});
