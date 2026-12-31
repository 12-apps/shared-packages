import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { DeletionReport } from "../../../account-deletion/types";
import { createWebAccountDeletion } from "../index";

/** "Excluir minha conta" and the pending-deletion screen as a React Native app draws them. */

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

const json = (status: number, body: unknown): Response =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

/** The screens over one scripted answer to every POST; `navigate` only when the host passes one. */
function onADevice(report: DeletionReport, answer: () => Response, navigate?: (url: string) => void) {
  const sent: unknown[] = [];
  const fetchImpl = async (_url: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    if (init?.method !== "POST") return json(200, { data: report });
    sent.push(init.body === undefined ? undefined : JSON.parse(String(init.body)));
    return answer();
  };
  const signOut = vi.fn(async () => undefined);
  const feature = createWebAccountDeletion(
    {
      mount: "https://shop.example/api/account-deletion",
      facts: { goes: ["Seu perfil"], stays: ["Seus pedidos, sem seu nome"] },
      timeZone: "UTC",
      fetchImpl,
      ...(navigate ? { navigate } : {}),
    },
    { useSession: () => ({ signIn: async () => undefined, signOut }) },
  );
  return { ...feature, sent, signOut };
}

const scheduled = (): Response => json(200, { data: { purgeAt: "2026-12-04T15:00:00.000Z" } });

describe("the Excluir minha conta page on a device", () => {
  it("draws the facts, sends with the return key and leaves through the host", async () => {
    const user = userEvent.setup();
    const navigate = vi.fn();
    const { DeleteAccountPage, sent, signOut } = onADevice(READY, scheduled, navigate);
    render(<DeleteAccountPage />);
    expect(await screen.findByText("Seu perfil")).toBeTruthy();
    expect(screen.getByRole("heading", { level: 1 })).toBe(screen.getByText("Excluir conta"));
    expect(screen.getByText("Seus pedidos, sem seu nome")).toBeTruthy();

    await user.type(screen.getByLabelText("Sua senha"), "certa123{Enter}");
    await waitFor(() => expect(navigate).toHaveBeenCalledExactlyOnceWith("/"));
    expect(sent).toEqual([{ password: "certa123" }]);
    expect(signOut).toHaveBeenCalledOnce();
  });

  it("has exactly one heading, of level 1, on the page and on the pending screen", async () => {
    const { DeleteAccountPage, PendingDeletionScreen } = onADevice(READY, scheduled);
    const levels = (): (string | null)[] => screen.getAllByRole("heading").map((heading) => heading.getAttribute("aria-level"));
    const { unmount } = render(<DeleteAccountPage />);
    expect(levels()).toEqual(["1"]);
    await screen.findByText("Seu perfil");
    expect(levels()).toEqual(["1"]);
    unmount();
    render(<PendingDeletionScreen purgeAt="2026-12-04T15:00:00.000Z" />);
    expect(levels()).toEqual(["1"]);
  });

  it("does not report a scheduled deletion as failed when the host passed no navigate", async () => {
    const user = userEvent.setup();
    const { DeleteAccountPage, sent, signOut } = onADevice(READY, scheduled);
    render(<DeleteAccountPage />);
    await user.type(await screen.findByLabelText("Sua senha"), "certa123");
    // A device has no `location` to leave through.
    vi.stubGlobal("location", undefined);
    await user.click(screen.getByTestId("delete-account-submit"));

    await waitFor(() => expect(signOut).toHaveBeenCalledOnce());
    // What follows the sign-out has run: a failure would be on the page by now.
    await act(async () => undefined);
    expect(sent).toHaveLength(1);
    await waitFor(() => expect(screen.queryByRole("alert")).toBeNull());
  });

  it("says a wrong password as an alert, and keeps what was typed", async () => {
    const user = userEvent.setup();
    const refused = (): Response => json(403, { error: "Senha incorreta.", code: "wrong-password" });
    const { DeleteAccountPage } = onADevice(READY, refused, vi.fn());
    render(<DeleteAccountPage />);
    const field = await screen.findByLabelText("Sua senha");
    await user.type(field, "errada12");
    await user.click(screen.getByTestId("delete-account-submit"));
    const refusal = await screen.findByRole("alert");
    expect(refusal.textContent).toBe("Senha incorreta.");
    // Android speaks a change only inside a live region.
    expect(refusal.getAttribute("aria-live")).toBe("polite");
    expect(field).toMatchObject({ value: "errada12" });
  });

  it("says a deletion already pending, and what blocks it, as they appear", async () => {
    const blockers = [{ kind: "order", label: "Um pedido em andamento na Loja.", href: "/pedidos/1" }];
    const { DeleteAccountPage } = onADevice({ ...READY, state: "pending", canSchedule: false, blockers }, scheduled);
    render(<DeleteAccountPage />);
    await screen.findByTestId("delete-account-blockers");
    const notices = screen.getAllByRole("status");
    expect(notices.map((notice) => notice.getAttribute("aria-live"))).toEqual(["polite", "polite"]);
  });

  it("opens what blocks the deletion through the host's navigate", async () => {
    const user = userEvent.setup();
    const navigate = vi.fn();
    const blocked: DeletionReport = {
      ...READY,
      canSchedule: false,
      blockers: [{ kind: "order", label: "Um pedido em andamento na Loja.", href: "/pedidos/1" }],
    };
    const { DeleteAccountPage } = onADevice(blocked, scheduled, navigate);
    render(<DeleteAccountPage blockerAction={() => "Ver pedido"} />);
    expect((await screen.findByTestId("delete-account-blockers")).textContent).toContain("Um pedido em andamento na Loja.");
    await user.click(screen.getByRole("link", { name: "Ver pedido" }));
    expect(navigate).toHaveBeenCalledExactlyOnceWith("/pedidos/1");
  });

  it("opens what would be given up through the host's navigate", async () => {
    const user = userEvent.setup();
    const navigate = vi.fn();
    const forfeits = [{ kind: "credit", label: "Loja", amount: "R$ 18,50", href: "/creditos" }];
    const { DeleteAccountPage } = onADevice({ ...READY, forfeits }, scheduled, navigate);
    render(<DeleteAccountPage forfeitAction={() => "Ver crédito"} />);
    await user.click(await screen.findByRole("link", { name: "Ver crédito" }));
    expect(navigate).toHaveBeenCalledExactlyOnceWith("/creditos");
  });

  it("lets a notice's link break into lines, and shrink to the card", async () => {
    const forfeits = [{ kind: "credit", label: "Loja", amount: "R$ 18,50", href: "/creditos" }];
    const { DeleteAccountPage } = onADevice({ ...READY, forfeits }, scheduled);
    render(<DeleteAccountPage forfeitAction={() => "Usar ou pedir devolução"} />);
    const words = await screen.findByText("Usar ou pedir devolução");
    expect(getComputedStyle(words).whiteSpace).toBe("pre-wrap");
    const room = getComputedStyle(words.parentElement as HTMLElement);
    expect([room.flexShrink, room.minWidth]).toEqual(["1", "0px"]);
  });
});

describe("the labels of the account deletion on a device, at a large type size", () => {
  const drawn = async (words: string): Promise<string> => getComputedStyle(await screen.findByText(words)).whiteSpace;

  it("breaks the button that deletes, and the one that signs in again", async () => {
    const { DeleteAccountPage } = onADevice(READY, scheduled);
    const { unmount } = render(<DeleteAccountPage />);
    expect(await drawn("Excluir minha conta")).toBe("pre-wrap");
    unmount();
    const { DeleteAccountPage: Google } = onADevice({ ...READY, confirm: "google" }, scheduled);
    render(<Google />);
    expect(await drawn("Entrar com o Google")).toBe("pre-wrap");
  });

  it("breaks the retry of a page that failed to load, and says the failure as it appears", async () => {
    const { DeleteAccountPage } = createWebAccountDeletion(
      { mount: "/api", facts: { goes: [], stays: [] }, timeZone: "UTC", fetchImpl: () => Promise.reject(new TypeError("Sem rede")) },
      { useSession: () => ({ signIn: async () => undefined, signOut: async () => undefined }) },
    );
    render(<DeleteAccountPage />);
    expect(await drawn("Tentar de novo")).toBe("pre-wrap");
    expect(screen.getByRole("alert").getAttribute("aria-live")).toBe("polite");
  });

  it("breaks both ways on from a deletion already scheduled", async () => {
    const { PendingDeletionScreen } = onADevice(READY, scheduled);
    render(<PendingDeletionScreen purgeAt="2026-12-04T15:00:00.000Z" />);
    expect(await drawn("Cancelar exclusão")).toBe("pre-wrap");
    expect(await drawn("Sair")).toBe("pre-wrap");
  });

  it("holds the buttons inside their card, which a row on a device does not", async () => {
    const { DeleteAccountPage, PendingDeletionScreen } = onADevice(READY, scheduled);
    const { unmount } = render(<DeleteAccountPage />);
    const submit = (await screen.findByTestId("delete-account-submit")).parentElement as HTMLElement;
    expect(getComputedStyle(submit).flexDirection).toBe("column");
    unmount();
    render(<PendingDeletionScreen purgeAt="2026-12-04T15:00:00.000Z" />);
    for (const id of ["deletion-pending-cancel", "deletion-pending-sign-out"]) {
      const room = getComputedStyle(screen.getByTestId(id).parentElement as HTMLElement);
      expect([room.flexDirection, room.flexShrink, room.maxWidth]).toEqual(["column", "1", "100%"]);
    }
  });
});
