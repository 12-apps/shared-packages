import { act, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { createSessionAuth, type SessionAuthConfig, type SessionContextValue } from "../session";

const API = "https://api.example.com/api/auth";

/**
 * A phone: the app keeps the credential and `fetchImpl` sends it. The backend
 * cannot take it back, so `/session` answers a user for as long as it is sent.
 */
function phone(online: { signout: boolean } = { signout: true }) {
  const kept: { credential: string | null } = { credential: "opaque" };
  const calls: string[] = [];
  const fetchImpl: typeof fetch = async (input) => {
    const path = String(input).slice(API.length);
    calls.push(kept.credential ? `${path} with credential` : path);
    if (path === "/session") return Response.json(kept.credential ? { user: { id: "u1" } } : {});
    if (path === "/csrf") return Response.json({ csrfToken: "token" });
    if (!online.signout) throw new TypeError("Network request failed");
    return Response.json({ url: "https://api.example.com/" });
  };
  const forget = async () => {
    calls.push("forget");
    await Promise.resolve();
    kept.credential = null;
  };
  /** What happened after the read on mount. */
  const asked = () => calls.slice(1);
  return { asked, fetchImpl, forget };
}

/** Mount a signed-in app and hand back its live session value. */
async function mounted(config: SessionAuthConfig): Promise<() => SessionContextValue> {
  const auth = createSessionAuth({ basePath: API, ...config });
  const seen: SessionContextValue[] = [];
  function Probe() {
    const value = auth.useSession();
    seen.push(value);
    return <output>{value.status}</output>;
  }
  render(
    <auth.SessionProvider>
      <Probe />
    </auth.SessionProvider>,
  );
  await waitFor(() => expect(screen.getByRole("status").textContent).toBe("authenticated"));
  return () => seen[seen.length - 1] as SessionContextValue;
}

/** The same, for a test that only signs out. */
async function signedIn(config: SessionAuthConfig): Promise<() => Promise<void>> {
  const session = await mounted(config);
  return () => session().signOut();
}

const status = () => screen.getByRole("status").textContent;

describe("signing out of an app that keeps its own credential", () => {
  it("ends the session at the backend, forgets the credential, then reads the session", async () => {
    const { asked, fetchImpl, forget } = phone();
    const signOut = await signedIn({ fetchImpl, forgetSignIn: forget });

    await act(signOut);

    expect(status()).toBe("unauthenticated");
    expect(asked()).toEqual(["/csrf with credential", "/signout with credential", "forget", "/session"]);
  });

  it("forgets the credential when the backend cannot be reached", async () => {
    const { fetchImpl, forget } = phone({ signout: false });
    const signOut = await signedIn({ fetchImpl, forgetSignIn: forget });

    await act(signOut);

    expect(status()).toBe("unauthenticated");
  });

  it("rejects and stays signed in when the credential could not be forgotten", async () => {
    const { asked, fetchImpl } = phone();
    const forgetSignIn = vi.fn(async () => Promise.reject(new Error("the store is locked")));
    const signOut = await signedIn({ fetchImpl, forgetSignIn });

    await act(() => expect(signOut()).rejects.toThrow("the store is locked"));

    expect(status()).toBe("authenticated");
    // No re-read: offline it would answer "nobody" with the credential still there.
    expect(asked().pop()).toBe("/signout with credential");
  });

  it("rejects when a session is still read after the credential was forgotten", async () => {
    const { fetchImpl } = phone();
    const signOut = await signedIn({ fetchImpl, forgetSignIn: async () => undefined });

    await act(() => expect(signOut()).rejects.toThrow("The sign-out did not complete"));

    expect(status()).toBe("authenticated");
  });
});

describe("a session read from before the sign-out that answers after it", () => {
  it.each(["with forgetSignIn", "with a cookie the backend clears"])("never brings the person back, %s", async (kind) => {
    const { fetchImpl, forget } = phone();
    const slow: ((response: Response) => void)[] = [];
    const held = { next: false };
    const app: typeof fetch = async (input, init) => {
      if (held.next && String(input).endsWith("/session")) {
        held.next = false;
        return new Promise((resolve) => {
          slow.push(resolve);
        });
      }
      const response = await fetchImpl(input, init);
      if (kind !== "with forgetSignIn" && String(input).endsWith("/signout")) await forget();
      return response;
    };
    const session = await mounted({ fetchImpl: app, ...(kind === "with forgetSignIn" ? { forgetSignIn: forget } : {}) });

    held.next = true;
    const early = session().refresh();
    await act(() => session().signOut());
    expect(status()).toBe("unauthenticated");
    await act(async () => {
      slow[0]?.(Response.json({ user: { id: "u1" } }));
      await early;
    });

    expect(slow).toHaveLength(1);
    expect(status()).toBe("unauthenticated");
  });
});

describe("signing out with no forgetSignIn, as a browser does", () => {
  it("posts the sign-out and reads the session", async () => {
    const { asked, fetchImpl } = phone();
    const signOut = await signedIn({ fetchImpl });

    await act(signOut);

    expect(asked()).toEqual(["/csrf with credential", "/signout with credential", "/session with credential"]);
  });

  it("rejects a failed request and reads nothing", async () => {
    const { asked, fetchImpl } = phone({ signout: false });
    const signOut = await signedIn({ fetchImpl });

    await act(() => expect(signOut()).rejects.toThrow("Network request failed"));

    expect(status()).toBe("authenticated");
    expect(asked().pop()).toBe("/signout with credential");
  });
});
