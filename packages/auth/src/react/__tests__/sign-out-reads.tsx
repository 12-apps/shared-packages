import { act, render, screen, waitFor } from "@testing-library/react";
import type { JSX } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { createSessionAuth, type SessionContextValue } from "../session";

const API = "https://api.example.com/api/auth";

interface Held {
  route: string;
  answer: () => void;
}

/**
 * A backend that renews the session on every `/session` answer, and a browser
 * that keeps the cookie. A held request is answered when the test says so.
 * With `deaf`, the `fetch` goes on after it is told to stop, as a host's may.
 */
function backend({ deaf = false }: { deaf?: boolean } = {}) {
  const jar: { user: string | null } = { user: "ana" };
  const holding = new Set<string>();
  const held: Held[] = [];
  const asked: string[] = [];
  const down = new Set<string>();

  const respond = (route: string, user: string | null): Response => {
    if (route === "/csrf") return Response.json({ csrfToken: "token" });
    if (route === "/signout") jar.user = null;
    else if (route.startsWith("/callback")) jar.user = "bia";
    else if (user) jar.user = user;
    if (route === "/session") return Response.json(user ? { user: { id: user } } : {});
    return Response.json({ url: "https://api.example.com/" });
  };
  const fetchImpl: typeof fetch = async (input, init) => {
    const route = String(input).slice(API.length);
    const { user } = jar;
    asked.push(route);
    if (down.has(route)) throw new TypeError("Network request failed");
    if (!holding.has(route)) return respond(route, user);
    return new Promise((resolve, reject) => {
      const stopped = () => !deaf && init?.signal?.aborted === true;
      held.push({ route, answer: () => (stopped() ? undefined : resolve(respond(route, user))) });
      if (!deaf) init?.signal?.addEventListener("abort", () => reject(new DOMException("Aborted", "AbortError")));
    });
  };
  return {
    asked: () => [...asked],
    fetchImpl,
    forget: async () => {
      jar.user = null;
    },
    hold: (route: string) => void holding.add(route),
    letGo: (route: string) => void holding.delete(route),
    answerHeld: () => {
      for (const request of held.splice(0)) request.answer();
    },
    answerFirst: () => held.shift()?.answer(),
    heldCount: () => held.length,
    fail: (route: string) => void down.add(route),
  };
}

type Backend = ReturnType<typeof backend>;

/** The cases, drawn by `Said`: the page's own element, or the phone's. */
export function describeSignOutReads(Said: (props: { children: string }) => JSX.Element): void {
  async function open(server: Backend, own = false, first = "ana"): Promise<() => SessionContextValue> {
    const auth = createSessionAuth({
      basePath: API,
      fetchImpl: server.fetchImpl,
      ...(own ? { forgetSignIn: server.forget } : {}),
    });
    const seen: SessionContextValue[] = [];
    function Probe() {
      const value = auth.useSession();
      seen.push(value);
      return <Said>{String((value.session?.user as { id?: string } | undefined)?.id ?? value.status)}</Said>;
    }
    render(
      <auth.SessionProvider>
        <Probe />
      </auth.SessionProvider>,
    );
    await screen.findByText(first);
    return () => seen[seen.length - 1] as SessionContextValue;
  }

  /** Start something that is not over yet: a promise in a list is not awaited. */
  async function begin(run: () => Promise<void>): Promise<Promise<void>[]> {
    const begun: Promise<void>[] = [];
    await act(async () => {
      begun.push(run());
    });
    return begun;
  }

  /** What a reload would find: the late answers in, then a fresh read. */
  async function readAgain(server: Backend, session: () => SessionContextValue): Promise<void> {
    server.letGo("/session");
    await act(async () => server.answerHeld());
    await act(() => session().refresh());
  }

  afterEach(() => {
    vi.useRealTimers();
  });

  describe.each([
    ["a cookie the backend clears", false],
    ["a sign-in the app forgets", true],
  ])("signing out of %s while the session is being read", (_kind, own) => {
    async function staysOut(count: number): Promise<void> {
      const slow = backend();
      const session = await open(slow, own);
      slow.hold("/session");
      for (let read = 0; read < count; read += 1) void session().refresh();
      await waitFor(() => expect(slow.heldCount()).toBe(count));
      slow.letGo("/session");

      await act(() => session().signOut());
      expect(screen.getByText("unauthenticated")).toBeTruthy();
      await readAgain(slow, session);

      expect(screen.getByText("unauthenticated")).toBeTruthy();
    }

    it("stays signed out when an open read is answered after it", () => staysOut(1));

    it("stays signed out when two open reads are answered after it", () => staysOut(2));

    it("keeps the session of a sign-in made right after it", async () => {
      const server = backend();
      const session = await open(server, own);
      server.hold("/session");
      void session().refresh();
      await waitFor(() => expect(server.heldCount()).toBe(1));
      server.letGo("/session");

      await act(() => session().signOut());
      await act(async () => {
        await session().signInWithPassword({ email: "bia@example.com", password: "secret" });
      });
      expect(screen.getByText("bia")).toBeTruthy();
      await readAgain(server, session);

      expect(screen.getByText("bia")).toBeTruthy();
    });

    it("ends after a read that goes on when told to stop", async () => {
      const server = backend({ deaf: true });
      const session = await open(server, own);
      server.hold("/session");
      void session().refresh();
      await waitFor(() => expect(server.heldCount()).toBe(1));
      server.letGo("/session");

      await act(async () => {
        const out = session().signOut();
        server.answerHeld();
        await out;
      });
      await readAgain(server, session);

      expect(screen.getByText("unauthenticated")).toBeTruthy();
    });

    it("does not wait for ever for a read that never answers", async () => {
      const server = backend({ deaf: true });
      const session = await open(server, own);
      server.hold("/session");
      void session().refresh();
      await waitFor(() => expect(server.heldCount()).toBe(1));
      server.letGo("/session");
      vi.useFakeTimers();

      await act(async () => {
        const out = session().signOut();
        await vi.advanceTimersByTimeAsync(1_999);
        expect(server.asked()).not.toContain("/csrf");
        await vi.advanceTimersByTimeAsync(1);
        await out;
      });

      expect(screen.getByText("unauthenticated")).toBeTruthy();
    });

    it("never shows the person again for a read answered after the wait is over", async () => {
      const server = backend({ deaf: true });
      const session = await open(server, own);
      server.hold("/session");
      void session().refresh();
      await waitFor(() => expect(server.heldCount()).toBe(1));
      server.letGo("/session");
      vi.useFakeTimers();
      await act(async () => {
        const out = session().signOut();
        await vi.advanceTimersByTimeAsync(2_000);
        await out;
      });
      vi.useRealTimers();

      await act(async () => server.answerHeld());

      expect(screen.getByText("unauthenticated")).toBeTruthy();
      expect(session().session).toBeNull();
    });
  });

  describe("reading the session while a sign-out is running", () => {
    it("starts the read once the sign-out is over", async () => {
      const server = backend();
      const session = await open(server);
      server.hold("/signout");
      const out = await begin(() => session().signOut());
      await waitFor(() => expect(server.heldCount()).toBe(1));
      const read = await begin(() => session().refresh());
      expect(server.asked()).toEqual(["/session", "/csrf", "/signout"]);

      await act(async () => {
        server.answerHeld();
        await Promise.all([...out, ...read]);
      });

      expect(server.asked()).toEqual(["/session", "/csrf", "/signout", "/session", "/session"]);
      expect(screen.getByText("unauthenticated")).toBeTruthy();
    });

    /** A sign-out whose request hangs past the wait, with a read then open beside it. */
    async function hungSignOut() {
      const slow = backend();
      const session = await open(slow);
      slow.hold("/signout");
      const [out] = await begin(() => session().signOut());
      await waitFor(() => expect(slow.heldCount()).toBe(1));
      vi.useFakeTimers();
      slow.hold("/session");
      await act(async () => {
        void session().refresh();
        await vi.advanceTimersByTimeAsync(2_000);
      });
      expect(slow.heldCount()).toBe(2);
      vi.useRealTimers();
      slow.letGo("/session");
      return { server: slow, session, out };
    }

    it("reads all the same when the sign-out request hangs, and voids that read when it ends", async () => {
      const { server, session, out } = await hungSignOut();

      await act(async () => {
        server.answerFirst();
        await out;
      });
      await readAgain(server, session);

      expect(screen.getByText("unauthenticated")).toBeTruthy();
    });

    it("shows who is really signed in when the backend renews the session beside a hung sign-out", async () => {
      const { server, session, out } = await hungSignOut();

      await act(async () => {
        server.answerHeld();
        await out;
      });

      expect(screen.getByText("ana")).toBeTruthy();
      await readAgain(server, session);
      expect(screen.getByText("ana")).toBeTruthy();
    });

    it("lets a person sign in while a sign-out hangs", async () => {
      const { session } = await hungSignOut();
      vi.useFakeTimers();

      await act(async () => {
        const signedIn = session().signInWithPassword({ email: "bia@example.com", password: "secret" });
        await vi.advanceTimersByTimeAsync(2_000);
        await signedIn;
      });

      expect(screen.getByText("bia")).toBeTruthy();
    });

    it("reads again when the sign-out fails after it stopped a read", async () => {
      const server = backend();
      server.hold("/session");
      const session = await open(server, false, "loading");
      server.fail("/csrf");
      server.letGo("/session");

      await act(async () => {
        await expect(session().signOut()).rejects.toThrow("Network request failed");
      });

      expect(await screen.findByText("ana")).toBeTruthy();
    });
  });
}
