import { act, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { detectAppleDevice } from "../../device-detection";
import { parseSignInUrl } from "../password-signin";
import {
  createSessionAuth,
  sameOriginCallbackUrl,
  type OpenSignIn,
  type SessionAuthConfig,
  type SessionContextValue,
} from "../session";

const API = "https://api.example.com/api/auth";
const NO_PAGE = { href: "/", origin: "" };

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

/** A backend that has a session once `state.signedIn` is true. */
function backend(state: { signedIn: boolean }) {
  return vi.fn<typeof fetch>(async (input) => {
    const url = String(input);
    if (url.endsWith("/session")) return Response.json(state.signedIn ? { user: { id: "u1" } } : {});
    if (url.endsWith("/csrf")) return Response.json({ csrfToken: "token" });
    return Response.json({ url: "https://api.example.com/" });
  });
}

/** Mount the provider and hand back the live session value. */
async function mount(config: SessionAuthConfig): Promise<() => SessionContextValue> {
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
  await waitFor(() => expect(screen.getByRole("status").textContent).not.toBe("loading"));
  return () => seen[seen.length - 1] as SessionContextValue;
}

describe("signing in through the host's openSignIn", () => {
  it("hands the host the provider and a callback inside the app, and submits no form", async () => {
    const submit = vi.spyOn(HTMLFormElement.prototype, "submit").mockImplementation(() => undefined);
    const state = { signedIn: false };
    const fetchImpl = backend(state);
    const openSignIn = vi.fn<OpenSignIn>(async () => {
      state.signedIn = true;
      return "signed-in";
    });
    const session = await mount({ fetchImpl, openSignIn });

    await act(() => session().signIn("google", "/orders/42"));

    expect(openSignIn).toHaveBeenCalledWith({ provider: "google", callbackUrl: "/orders/42" });
    await waitFor(() => expect(screen.getByRole("status").textContent).toBe("authenticated"));
    expect(submit).not.toHaveBeenCalled();
    expect(fetchImpl.mock.calls.map(([url]) => String(url))).not.toContain(`${API}/csrf`);
  });

  it("never hands the host a callback on another origin", async () => {
    const openSignIn = vi.fn<OpenSignIn>(async () => "cancelled");
    const session = await mount({ fetchImpl: backend({ signedIn: false }), openSignIn });

    await act(() => session().signIn("google", "//evil.example/steal"));

    expect(openSignIn).toHaveBeenCalledWith({ provider: "google", callbackUrl: "/" });
  });

  it("never takes the runtime's own address for the app's, which a development server gives a phone", async () => {
    const openSignIn = vi.fn<OpenSignIn>(async () => "cancelled");
    const session = await mount({ fetchImpl: backend({ signedIn: false }), openSignIn });

    await act(() => session().signIn("google"));
    await act(() => session().signIn("google", `${window.location.origin}/orders`));

    expect(openSignIn.mock.calls.map(([request]) => request.callbackUrl)).toEqual(["/", "/"]);
  });

  it("refuses another provider while one is open, and takes it afterwards", async () => {
    const answers: ((outcome: "cancelled") => void)[] = [];
    const openSignIn = vi.fn<OpenSignIn>(
      () =>
        new Promise((resolve) => {
          answers.push(resolve);
        }),
    );
    const session = await mount({ fetchImpl: backend({ signedIn: false }), openSignIn });

    const google = session().signIn("google");
    await expect(session().signIn("apple")).rejects.toThrow("Another sign-in is still open");
    expect(openSignIn).toHaveBeenCalledTimes(1);
    answers[0]?.("cancelled");
    await google;

    const apple = session().signIn("apple");
    expect(openSignIn).toHaveBeenLastCalledWith({ provider: "apple", callbackUrl: "/" });
    answers[1]?.("cancelled");
    await apple;
  });

  it("resolves quietly when the person closed the browser", async () => {
    const session = await mount({
      fetchImpl: backend({ signedIn: false }),
      openSignIn: async () => "cancelled",
    });

    await expect(act(() => session().signIn("google"))).resolves.toBeUndefined();

    expect(session().status).toBe("unauthenticated");
  });

  it.each(["failed", "signed-in"] as const)(
    "rejects a %s answer that left no session behind",
    async (outcome) => {
      const session = await mount({
        fetchImpl: backend({ signedIn: false }),
        openSignIn: async () => outcome,
      });

      await expect(act(() => session().signIn("google"))).rejects.toThrow("did not complete");
    },
  );

  it("joins a second tap to the attempt under way, then allows another", async () => {
    const answers: ((outcome: "cancelled") => void)[] = [];
    const openSignIn = vi.fn<OpenSignIn>(
      () =>
        new Promise((resolve) => {
          answers.push(resolve);
        }),
    );
    const session = await mount({ fetchImpl: backend({ signedIn: false }), openSignIn });

    const first = session().signIn("google");
    const second = session().signIn("google");
    expect(openSignIn).toHaveBeenCalledTimes(1);
    answers[0]?.("cancelled");
    await Promise.all([first, second]);

    const third = session().signIn("google");
    expect(openSignIn).toHaveBeenCalledTimes(2);
    answers[1]?.("cancelled");
    await third;
  });
});

describe("the browser's own sign-in", () => {
  it("still posts the form with the CSRF token and the callback", async () => {
    const posted: Record<string, string>[] = [];
    vi.spyOn(HTMLFormElement.prototype, "submit").mockImplementation(function (this: HTMLFormElement) {
      posted.push({
        action: this.action,
        method: this.method,
        ...(Object.fromEntries(new FormData(this)) as Record<string, string>),
      });
      this.remove();
    });
    const session = await mount({ fetchImpl: backend({ signedIn: false }) });

    await act(() => session().signIn("google", "/orders"));

    expect(posted).toEqual([
      { action: `${API}/signin/google`, method: "post", csrfToken: "token", callbackUrl: "/orders" },
    ]);
  });
});

describe("two session reads at once", () => {
  it("does not let a slow read from before a sign-in undo it", async () => {
    const state = { signedIn: false };
    const fetchImpl = backend(state);
    const openSignIn = async () => {
      state.signedIn = true;
      return "signed-in" as const;
    };
    const session = await mount({ fetchImpl, openSignIn });
    const slow: ((response: Response) => void)[] = [];
    fetchImpl.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          slow.push(resolve);
        }),
    );

    const early = session().refresh();
    await act(() => session().signIn("google"));
    expect(screen.getByRole("status").textContent).toBe("authenticated");
    await act(async () => {
      slow[0]?.(Response.json({}));
      await early;
    });

    expect(slow).toHaveLength(1);
    expect(screen.getByRole("status").textContent).toBe("authenticated");
  });
});

describe("a session read that fails while an older one is open", () => {
  it.each([
    ["the network", async () => Promise.reject(new TypeError("Network request failed"))],
    ["a refusal", async () => new Response(null, { status: 503 })],
  ])("still takes the older answer after %s", async (_kind, failing) => {
    const fetchImpl = backend({ signedIn: true });
    const session = await mount({ fetchImpl });
    const slow: ((response: Response) => void)[] = [];
    fetchImpl.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          slow.push(resolve);
        }),
    );
    fetchImpl.mockImplementationOnce(failing);

    const early = session().refresh();
    await act(() => session().refresh());
    expect(screen.getByRole("status").textContent).toBe("unauthenticated");
    await act(async () => {
      slow[0]?.(Response.json({ user: { id: "u1" } }));
      await early;
    });

    expect(screen.getByRole("status").textContent).toBe("authenticated");
  });
});

describe("a callback on a page whose origin is opaque", () => {
  const SANDBOXED = { href: "about:srcdoc", origin: "null" };

  it("keeps a plain path", () => {
    expect(sameOriginCallbackUrl("/orders", SANDBOXED)).toBe("/orders");
  });

  it.each(["null/x", "null", "//evil.example", "https://evil.example"])("refuses %j", (raw) => {
    expect(sameOriginCallbackUrl(raw, SANDBOXED)).toBe("about:srcdoc");
  });
});

describe("a callback with no page address to compare it with", () => {
  it("keeps a plain path", () => {
    expect(sameOriginCallbackUrl("/orders/42?a=1", NO_PAGE)).toBe("/orders/42?a=1");
  });

  it.each(["//evil.example/steal", "//callback.invalid/x", "https://evil.example", "/\\evil.example", "foo"])(
    "refuses %j",
    (raw) => {
      expect(sameOriginCallbackUrl(raw, NO_PAGE)).toBe("/");
    },
  );

  it("judges the text and not the device's URL, which may read //host as a path", () => {
    vi.stubGlobal(
      "URL",
      class {
        origin = "http://same";
      },
    );
    expect(sameOriginCallbackUrl("//evil.example/steal", NO_PAGE)).toBe("/");
  });
});

describe("React Native's narrower globals", () => {
  it("reads a sign-in answer whose query cannot be decoded as a refusal", () => {
    vi.stubGlobal(
      "URL",
      class {
        searchParams = {
          get: () => {
            throw new URIError("URI malformed");
          },
        };
      },
    );
    expect(parseSignInUrl("https://api.example.com/?error=%")).toEqual({ ok: false, reason: "unknown" });
  });

  it("detects no Apple device from a navigator with no user agent", () => {
    vi.stubGlobal("navigator", { product: "ReactNative" });
    expect(detectAppleDevice().isAppleDevice).toBe(false);
  });
});
