import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { DeletionReport } from "../../../account-deletion/types";
import { createWebAccountDeletion } from "../index";

/** In a browser, what the page does when the host passed no `navigate`, what a refusal ties to the field, and how a notice's link breaks. */

afterEach(() => {
  vi.unstubAllGlobals();
});

const READY: DeletionReport = {
  state: "active",
  purgeAt: null,
  graceDays: 15,
  blockers: [],
  forfeits: [],
  confirm: "password",
  freshSignIn: false,
  canSchedule: true,
};

const json = (status: number, body: unknown): Response => new Response(JSON.stringify(body), { status });

const pageOver = (answer: () => Response, report: DeletionReport = READY) =>
  createWebAccountDeletion(
    {
      mount: "/api/account-deletion",
      facts: { goes: ["Seu perfil"], stays: [] },
      timeZone: "UTC",
      fetchImpl: async (_url, init) => (init?.method === "POST" ? answer() : json(200, { data: report })),
    },
    { useSession: () => ({ signIn: async () => undefined, signOut: async () => undefined }) },
  ).DeleteAccountPage;

describe("the Excluir minha conta page in a browser", () => {
  it("leaves through the browser when the host passed no navigate", async () => {
    const user = userEvent.setup();
    const Page = pageOver(() => json(200, { data: { purgeAt: "2026-12-04T15:00:00.000Z" } }));
    render(<Page />);
    await user.type(await screen.findByLabelText("Sua senha"), "certa123");
    const assign = vi.fn();
    vi.stubGlobal("location", { assign });
    await user.click(screen.getByTestId("delete-account-submit"));
    await waitFor(() => expect(assign).toHaveBeenCalledExactlyOnceWith("/"));
  });

  it("describes the field by the refusal, and by nothing before one", async () => {
    const user = userEvent.setup();
    const Page = pageOver(() => json(403, { error: "Senha incorreta.", code: "wrong-password" }));
    render(<Page />);
    const field = await screen.findByLabelText("Sua senha");
    expect(field.getAttribute("aria-describedby") ?? "").not.toContain("delete-account-error");
    await user.type(field, "errada12");
    await user.click(screen.getByTestId("delete-account-submit"));
    const refusal = await screen.findByRole("alert");
    expect(refusal.textContent).toBe("Senha incorreta.");
    expect(field.getAttribute("aria-describedby")).toContain(refusal.id);
    expect(refusal.id).toBe("delete-account-error");
  });

  it.each([
    { screen: "a phone", narrow: true, breaks: "normal" },
    { screen: "a wider screen", narrow: false, breaks: "nowrap" },
  ])("draws a notice's link on $screen so it stays in the card", async ({ narrow, breaks }) => {
    vi.stubGlobal("matchMedia", (query: string) => ({
      matches: narrow,
      media: query,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    }));
    const forfeits = [{ kind: "credit", label: "Loja", amount: "R$ 18,50", href: "/creditos" }];
    const Page = pageOver(() => json(200, {}), { ...READY, forfeits });
    render(<Page forfeitAction={() => "Usar ou pedir devolução"} />);
    const words = await screen.findByText("Usar ou pedir devolução");
    expect(getComputedStyle(words).whiteSpace || "normal").toBe(breaks);
  });
});
