import type { ReactNode } from "react";

import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Text } from "react-native";
import { describe, expect, it, vi } from "vitest";

import { AuthCard, AuthFooter, PROVIDER_DIVIDER_TEST_ID, ProviderBlock, type AuthLink } from "../card";
import { SIGNUP_ACTIONS_TEST_ID, SignupActions } from "../signup-actions";
import { CardFitContext, NO_FIT } from "../../screens/card-fit.base";

/** The card of the sign-in pages as a React Native app draws it. */

/** A host's own link: a React Native text it can press. */
function hostLink(open: (to: string) => void): AuthLink {
  return function HostLink({ to, children, "data-testid": testID }: { to: string; children: ReactNode; "data-testid"?: string }) {
    return (
      <Text role="link" testID={testID} onPress={() => open(to)}>
        {children}
      </Text>
    );
  };
}

describe("the auth card on a device", () => {
  it("draws its heading, the divider between two ways in and the host's link", async () => {
    const open = vi.fn();
    render(
      <AuthCard title="Entrar" subtitle="Bem-vinda de volta" maxWidth={460} branding={<Text>Minha loja</Text>}>
        <ProviderBlock label="ou">
          <Text>Continuar com o Google</Text>
        </ProviderBlock>
        <AuthFooter prompt="Novo por aqui?" linkText="Crie uma conta" to="/criar" Link={hostLink(open)} dataTestId="go-to-signup" />
      </AuthCard>,
    );
    expect(screen.getByRole("heading", { name: "Entrar" })).toBeTruthy();
    expect(screen.getByText("Bem-vinda de volta")).toBeTruthy();
    expect(screen.getByText("Minha loja")).toBeTruthy();
    expect(screen.getByTestId(PROVIDER_DIVIDER_TEST_ID).textContent).toBe("ou");

    await userEvent.setup().click(screen.getByRole("link", { name: "Crie uma conta" }));
    expect(open).toHaveBeenCalledExactlyOnceWith("/criar");
  });

  it.each([
    ["in place while every field is in view", false],
    ["pinned while some fields are scrolled away", true],
  ])("draws the sign-up actions %s", (_case, scrolls) => {
    render(
      <CardFitContext.Provider value={{ ...NO_FIT, scrolls }}>
        <SignupActions>
          <Text>Criar conta</Text>
        </SignupActions>
      </CardFitContext.Provider>,
    );
    const actions = screen.getByTestId(SIGNUP_ACTIONS_TEST_ID);
    expect(actions.textContent).toBe("Criar conta");
    const edge = window.getComputedStyle(actions).borderTopColor;
    expect(edge === "rgba(0, 0, 0, 0)" || edge === "transparent").toBe(!scrolls);
  });
});
