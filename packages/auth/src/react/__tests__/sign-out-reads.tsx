import { act, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { SessionContextValue } from "../session";
import { backend, begin, openAll, readAgain, type Backend, type Drawn } from "./sign-out-backend";

/** The cases, drawn by `Said`: the page's own element, or the phone's. */
export function describeSignOutReads(Said: Drawn): void {
  const open = async (server: Backend, own = false, first = "ana"): Promise<() => SessionContextValue> => {
    const [session] = await openAll(Said, server, { first, ...(own ? { forgetSignIn: server.forget } : {}) });
    return session as () => SessionContextValue;
  };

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

      const out = await begin(() => session().signOut());
      expect(slow.asked()).not.toContain("/csrf");
      await act(async () => {
        slow.answerHeld();
        await Promise.all(out);
      });
      expect(screen.getByText("unauthenticated")).toBeTruthy();
      await readAgain(slow, session);

      expect(screen.getByText("unauthenticated")).toBeTruthy();
    }

    it("lets an open read finish first, and stays signed out", () => staysOut(1));

    it("lets two open reads finish first, and stays signed out", () => staysOut(2));

    it("keeps the session of a sign-in made right after it", async () => {
      const server = backend();
      const session = await open(server, own);
      server.hold("/session");
      void session().refresh();
      await waitFor(() => expect(server.heldCount()).toBe(1));
      server.letGo("/session");

      const out = await begin(() => session().signOut());
      await act(async () => {
        server.answerHeld();
        await Promise.all(out);
        await session().signInWithPassword({ email: "bia@example.com", password: "secret" });
      });
      expect(screen.getByText("bia")).toBeTruthy();
      await readAgain(server, session);

      expect(screen.getByText("bia")).toBeTruthy();
    });

    it("stops a read that takes too long, and stays signed out when it is answered", async () => {
      const server = backend();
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

      expect(vi.getTimerCount()).toBe(0);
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

    it("shows the answer of the read it waited for when the sign-out fails", async () => {
      const server = backend();
      server.hold("/session");
      const session = await open(server, false, "loading");
      server.fail("/csrf");

      const out = await begin(() => expect(session().signOut()).rejects.toThrow("Network request failed"));
      await act(async () => {
        server.answerHeld();
        await Promise.all(out);
      });

      expect(screen.getByText("ana")).toBeTruthy();
      expect(server.asked()).toEqual(["/session", "/csrf"]);
    });
  });
}
