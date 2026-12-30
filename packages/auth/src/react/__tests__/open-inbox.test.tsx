import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import type { EmailAuth } from "../create-email-auth";
import { createEmailAuthScreens, type ScreensSession } from "../screens";
import { inboxLink } from "../screens/inbox-link";
import { PT_BR as SCREEN_COPY } from "../screens/pt-BR";

/**
 * "Confira seu e-mail" opens the person's webmail on the message, when the
 * address says which webmail that is.
 */

describe("inboxLink", () => {
  it("searches Gmail for the sender, in every folder, in the default account", () => {
    const link = inboxLink("Ana@Gmail.com", "Paladira");
    expect(link?.provider).toBe("Gmail");
    expect(link?.href).toMatch(/^https:\/\/mail\.google\.com\/mail\/u\/0\/#search\//);
    expect(decodeURIComponent(link?.href.split("#search/")[1] ?? "")).toBe(
      "from:Paladira in:anywhere newer_than:1d",
    );
  });

  it("quotes a sender of several words, so the search reads it as one name", () => {
    const link = inboxLink("ana@gmail.com", "Paladira Pay");
    expect(decodeURIComponent(link?.href.split("#search/")[1] ?? "")).toBe(
      'from:"Paladira Pay" in:anywhere newer_than:1d',
    );
  });

  it("opens the Gmail account unfiltered without a sender", () => {
    expect(inboxLink("ana@googlemail.com")?.href).toBe("https://mail.google.com/mail/u/0/");
  });

  it("never puts the address in Gmail's account slot, a +alias included", () => {
    // `/u/<address>/` answered "Temporary Error (404)" in production for
    // `thomfilg.bingo+teste@gmail.com` (FUT-3533).
    const href = inboxLink("ana.souza+loja@gmail.com", "Paladira")?.href ?? "";
    expect(href.startsWith("https://mail.google.com/mail/u/0/#search/")).toBe(true);
    expect(href).not.toContain("ana.souza");
    expect(inboxLink("ana.souza+loja@gmail.com")?.href).toBe("https://mail.google.com/mail/u/0/");
  });

  it.each(["hotmail.com", "hotmail.com.br", "hotmail.co.uk", "hotmail.fr", "outlook.com", "outlook.com.br", "live.com", "msn.com"])(
    "opens Outlook for @%s, signed in as the address",
    (domain) => {
      const link = inboxLink(`ana@${domain}`, "Paladira");
      expect(link?.provider).toBe("Outlook");
      const url = new URL(link?.href ?? "");
      expect(url.origin + url.pathname).toBe("https://outlook.live.com/mail/0/");
      expect(url.searchParams.get("login_hint")).toBe(`ana@${domain}`);
    },
  );

  it("searches Yahoo for the sender", () => {
    expect(inboxLink("ana@yahoo.com.br", "Paladira")?.href).toBe(
      "https://mail.yahoo.com/d/search/keyword=from%253APaladira",
    );
  });

  it.each(["ana@empresa.com.br", "ana@terra.com.br", "not-an-address", "ana@hotmail", "ana@outlook.example.com", "x@gmail.com@evil.com"])("offers nothing for %s", (email) => {
    expect(inboxLink(email, "Paladira")).toBeNull();
  });
});

const session: ScreensSession = {
  signInWithPassword: vi.fn(async () => ({ ok: false as const, reason: "unknown" as const })),
};

function client(): EmailAuth {
  return {
    signUp: vi.fn(async () => ({ ok: true as const, data: { status: "verification-sent" as const } })),
  } as unknown as EmailAuth;
}

async function signUp(email: string, inboxSender?: string) {
  const { EmailSignupForm } = createEmailAuthScreens({
    client: client(),
    copy: SCREEN_COPY,
    useSession: () => session,
    ...(inboxSender === undefined ? {} : { inboxSender }),
  });
  render(<EmailSignupForm callbackUrl="/" onBeforeSubmit={async () => {}} onSignedIn={() => {}} />);
  fireEvent.change(document.getElementById("signup-email") as HTMLInputElement, { target: { value: email } });
  fireEvent.change(document.getElementById("signup-password") as HTMLInputElement, {
    target: { value: "senha1234" },
  });
  fireEvent.submit(screen.getByTestId("email-signup-form"));
  await screen.findByTestId("signup-verification-sent");
}

/** WCAG's relative luminance of an `rgb()` colour. */
function luminance(colour: string): number {
  const [r = 0, g = 0, b = 0] = (colour.match(/\d+/g) ?? []).map((channel) => {
    const value = Number(channel) / 255;
    return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

describe("the account-created screen", () => {
  it("offers to open Gmail on the confirmation, in a new tab", async () => {
    await signUp("ana@gmail.com", "Paladira");

    const button = screen.getByTestId("signup-open-inbox");
    expect(button.textContent).toBe("Abrir o Gmail");
    expect(button.getAttribute("href")).toContain("#search/from%3APaladira");
    expect(button.getAttribute("target")).toBe("_blank");
    expect(button.getAttribute("rel")).toBe("noopener noreferrer");
  });

  it("puts the button inside the alert, with the provider's mark", async () => {
    await signUp("ana@gmail.com", "Paladira");

    const button = screen.getByTestId("signup-open-inbox");
    expect(screen.getByTestId("signup-verification-sent").contains(button)).toBe(true);
    expect(button.querySelector("img[aria-hidden='true']")?.getAttribute("alt")).toBe("");
  });

  it("lays white behind the button only, never on the alert's space above it", async () => {
    await signUp("ana@gmail.com", "Paladira");

    const button = screen.getByTestId("signup-open-inbox");
    const ground = button.parentElement?.previousElementSibling as HTMLElement;
    expect(getComputedStyle(ground).position).toBe("absolute");
    expect(getComputedStyle(ground).top).toBe("4px");
    expect(Number.parseFloat(getComputedStyle(ground).bottom)).toBe(0);
  });

  it("gives the button an edge that reads on its white, under the alert's faint border", async () => {
    await signUp("ana@gmail.com", "Paladira");

    const drawn = screen.getByTestId("signup-open-inbox").parentElement?.nextElementSibling as HTMLElement;
    const edge = getComputedStyle(drawn);
    expect(drawn.hasAttribute("inert")).toBe(true);
    expect(edge.opacity).toBe("1");
    expect(edge.borderTopStyle).toBe("solid");
    // The ink is see-through: what it reads as is what it leaves of the white under it.
    const [, , , ink = 1] = (edge.borderTopColor.match(/[\d.]+/g) ?? []).map(Number);
    const left = Math.round(255 * (1 - ink));
    expect(luminance(edge.borderTopColor)).toBe(0);
    // Over 5 on white is what leaves 3 on the green panel and on the white a press darkens.
    expect(1.05 / (luminance(`rgb(${left}, ${left}, ${left})`) + 0.05)).toBeGreaterThanOrEqual(5);
  });

  it("offers to open Outlook for a Hotmail address", async () => {
    await signUp("ana@hotmail.com", "Paladira");

    const button = screen.getByTestId("signup-open-inbox");
    expect(button.textContent).toBe("Abrir o Outlook");
    expect(button.querySelector("img[aria-hidden='true']")?.getAttribute("alt")).toBe("");
  });

  it("offers no button for an address whose webmail it cannot tell", async () => {
    await signUp("ana@empresa.com.br", "Paladira");

    await waitFor(() => expect(screen.queryByTestId("signup-open-inbox")).toBeNull());
  });
});
