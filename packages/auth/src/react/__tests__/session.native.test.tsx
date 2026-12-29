import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { Pressable, Text } from "react-native";
import { describe, expect, it } from "vitest";

import { createSessionAuth, type SignInOutcome } from "../session";

/** A phone screen: who is signed in, and one button that opens the browser. */
function mountPhone(outcome: SignInOutcome) {
  const phone = { signedIn: false };
  const auth = createSessionAuth({
    basePath: "https://api.example.com/api/auth",
    fetchImpl: async () => Response.json(phone.signedIn ? { user: { name: "Ana" } } : {}),
    openSignIn: async () => {
      phone.signedIn = outcome === "signed-in";
      return outcome;
    },
    forgetSignIn: async () => {
      phone.signedIn = false;
    },
  });
  function Screen() {
    const { session, status, signIn, signOut } = auth.useSession();
    const [said, setSaid] = useState("nothing yet");
    const enter = () =>
      signIn("google").then(
        () => setSaid("came back"),
        () => setSaid("refused"),
      );
    return (
      <>
        <Text>{session?.user?.name ?? status}</Text>
        <Text>{said}</Text>
        <Pressable role="button" onPress={() => void enter()}>
          <Text>Google</Text>
        </Pressable>
        <Pressable role="button" onPress={() => void signOut()}>
          <Text>Sign out</Text>
        </Pressable>
      </>
    );
  }
  render(
    <auth.SessionProvider>
      <Screen />
    </auth.SessionProvider>,
  );
}

describe("the session on React Native", () => {
  it.each([
    ["signed-in", "came back", "Ana"],
    ["cancelled", "came back", "unauthenticated"],
    ["failed", "refused", "unauthenticated"],
  ] as const)("draws a %s sign-in", async (outcome, said, who) => {
    mountPhone(outcome);
    expect(await screen.findByText("unauthenticated")).toBeTruthy();

    await userEvent.setup().click(screen.getByRole("button", { name: "Google" }));

    expect(await screen.findByText(said)).toBeTruthy();
    expect(await screen.findByText(who)).toBeTruthy();
  });

  it("signs out with a sign-out request that fails: this backend answers no CSRF token", async () => {
    mountPhone("signed-in");
    const person = userEvent.setup();
    await person.click(screen.getByRole("button", { name: "Google" }));
    expect(await screen.findByText("Ana")).toBeTruthy();

    await person.click(screen.getByRole("button", { name: "Sign out" }));

    expect(await screen.findByText("unauthenticated")).toBeTruthy();
  });
});
