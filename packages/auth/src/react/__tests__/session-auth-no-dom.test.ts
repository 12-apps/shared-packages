// @vitest-environment node
import { createElement, type ReactNode } from "react";
import { renderToString } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { createSessionAuth, type SessionAuthConfig, type SessionContextValue } from "../session";

const API = "https://api.example.com/api/auth";

/** The session value of one render with neither `window` nor `document`. */
function sessionOf(config: SessionAuthConfig): SessionContextValue {
  const auth = createSessionAuth({ basePath: API, ...config });
  const seen: SessionContextValue[] = [];
  function Probe(): ReactNode {
    seen.push(auth.useSession());
    return null;
  }
  renderToString(createElement(auth.SessionProvider, null, createElement(Probe)));
  return seen[0] as SessionContextValue;
}

describe("the session surface with no browser", () => {
  it("names the missing option before any request leaves", async () => {
    const fetchImpl = vi.fn<typeof fetch>();
    await expect(sessionOf({ fetchImpl }).signIn("google")).rejects.toThrow("openSignIn");
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("posts a password with a callback inside the app", async () => {
    const fetchImpl = vi.fn<typeof fetch>(async (input) =>
      String(input).endsWith("/csrf")
        ? Response.json({ csrfToken: "token" })
        : Response.json({ url: "https://api.example.com/?error=CredentialsSignin&code=invalid-credentials" }),
    );
    const result = await sessionOf({ fetchImpl }).signInWithPassword({
      email: "a@example.com",
      password: "secret",
      callbackUrl: "https://evil.example/",
    });

    expect(result).toEqual({ ok: false, reason: "invalid-credentials" });
    const body = new URLSearchParams(String(fetchImpl.mock.calls[1]?.[1]?.body));
    expect(body.get("callbackUrl")).toBe("/");
  });
});
