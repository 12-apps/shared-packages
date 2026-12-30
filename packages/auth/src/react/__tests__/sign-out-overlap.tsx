import { act, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { SessionContextValue } from "../session";
import { backend, begin, openAll, type Backend, type Drawn } from "./sign-out-backend";

/** Sign-outs that overlap, that fail, or that another provider is reading beside. */
export function describeSignOutOverlap(Said: Drawn): void {
  const open = async (server: Backend, forgetSignIn?: () => Promise<void>): Promise<() => SessionContextValue> => {
    const [session] = await openAll(Said, server, forgetSignIn ? { forgetSignIn } : {});
    return session as () => SessionContextValue;
  };

  /** Begin a sign-out whose request is held, and swallow its failure if the case makes it fail. */
  async function beginHeld(server: Backend, session: () => SessionContextValue, sofar: number): Promise<void> {
    server.hold("/signout");
    await begin(() => session().signOut().catch(() => undefined));
    expect(server.heldOn("/signout")).toHaveLength(sofar + 1);
  }

  /** Read with the answer held back, so that a sign-out finds it open. */
  async function beginRead(server: Backend, session: () => SessionContextValue): Promise<Promise<void>[]> {
    server.hold("/session");
    const read = await begin(() => session().refresh());
    server.letGo("/session");
    return read;
  }

  /** Let the two seconds pass after which a sign-out stops the reads it waits for. */
  async function outlast(run: () => Promise<unknown> = async () => undefined): Promise<void> {
    vi.useFakeTimers();
    await act(async () => {
      const over = run();
      await vi.advanceTimersByTimeAsync(2_000);
      await over;
    });
    vi.useRealTimers();
  }

  const reads = (server: Backend): number => server.asked().filter((route) => route === "/session").length;

  afterEach(() => {
    vi.useRealTimers();
  });

  describe("a read while more than one sign-out runs", () => {
    it("ends before the sign-out that was asked for in the same tick", async () => {
      const server = backend();
      const session = await open(server);
      server.hold("/session");
      const out = await begin(() => {
        void session().refresh();
        return session().signOut();
      });
      expect(server.asked()).toEqual(["/session", "/session"]);
      server.letGo("/session");

      await act(async () => {
        server.answerHeld();
        await Promise.all(out);
      });

      expect(server.asked()).toEqual(["/session", "/session", "/csrf", "/signout", "/session"]);
      expect(screen.getByText("unauthenticated")).toBeTruthy();
    });

    it("goes on waiting for the second when the first one fails", async () => {
      const server = backend();
      const session = await open(server);
      await beginHeld(server, session, 0);
      const read = await begin(() => session().refresh());
      await beginHeld(server, session, 1);

      await act(async () => server.heldOn("/signout")[0]?.fail());
      expect(reads(server)).toBe(1);
      await act(async () => {
        server.answerHeld();
        await Promise.all(read);
      });

      expect(screen.getByText("unauthenticated")).toBeTruthy();
    });

    it("is not asked again beside the second when the first one stopped it and failed", async () => {
      const server = backend();
      const session = await open(server);
      const read = await beginRead(server, session);
      server.hold("/signout");
      await outlast(async () => {
        void session().signOut().catch(() => undefined);
        void session().signOut().catch(() => undefined);
      });
      expect(server.heldOn("/signout")).toHaveLength(2);

      await act(async () => server.heldOn("/signout")[0]?.fail());
      expect(reads(server)).toBe(2);
      await act(async () => {
        server.answerHeld();
        await Promise.all(read);
      });

      expect(screen.getByText("unauthenticated")).toBeTruthy();
    });

    it("goes on waiting for the first when the second one ends before it", async () => {
      const server = backend();
      const session = await open(server);
      await beginHeld(server, session, 0);
      await beginHeld(server, session, 1);

      await act(async () => server.heldOn("/signout")[1]?.fail());
      const read = await begin(() => session().refresh());
      expect(reads(server)).toBe(1);
      await act(async () => {
        server.answerHeld();
        await Promise.all(read);
      });

      expect(screen.getByText("unauthenticated")).toBeTruthy();
    });

    it("waits two seconds in all, however many sign-outs come", async () => {
      const server = backend();
      const session = await open(server);
      await beginHeld(server, session, 0);
      vi.useFakeTimers();
      await begin(() => session().refresh());
      await act(() => vi.advanceTimersByTimeAsync(1_000));
      await beginHeld(server, session, 1);
      await act(async () => {
        server.heldOn("/signout")[0]?.fail();
        await vi.advanceTimersByTimeAsync(999);
      });
      expect(reads(server)).toBe(1);

      await act(() => vi.advanceTimersByTimeAsync(1));

      expect(reads(server)).toBe(2);
    });
  });

  describe("the last read of a sign-out", () => {
    it("shows nobody when another sign-out stopped it and nothing answers after", async () => {
      const server = backend();
      const session = await open(server);
      server.hold("/session");
      const first = await begin(() => session().signOut());
      expect(server.heldOn("/session")).toHaveLength(1);
      server.fail("/csrf");
      server.fail("/session");

      await outlast(async () => {
        await expect(session().signOut()).rejects.toThrow("Network request failed");
        await Promise.all(first);
      });

      expect(reads(server)).toBe(3);
      expect(screen.getByText("unauthenticated")).toBeTruthy();
      expect(session().session).toBeNull();
    });

    it("starts as soon as the request of the other sign-out is over", async () => {
      const server = backend();
      const session = await open(server);
      await beginHeld(server, session, 0);
      await beginHeld(server, session, 1);
      server.hold("/session");
      await act(async () => server.heldOn("/signout")[1]?.answer());
      expect(reads(server)).toBe(1);

      await act(async () => server.heldOn("/signout")[0]?.answer());

      expect(server.heldOn("/session")).toHaveLength(2);
      await act(async () => server.answerHeld());
      expect(screen.getByText("unauthenticated")).toBeTruthy();
    });
  });

  describe("two sign-outs at once", () => {
    it("both end, with no wait of one for the other", async () => {
      const server = backend();
      const session = await open(server);
      vi.useFakeTimers();

      await act(async () => {
        await Promise.all([session().signOut(), session().signOut()]);
      });

      expect(screen.getByText("unauthenticated")).toBeTruthy();
      expect(vi.getTimerCount()).toBe(0);
    });

    it("both wait for a read that goes on when told to stop", async () => {
      const server = backend({ deaf: true });
      const session = await open(server);
      await beginRead(server, session);
      vi.useFakeTimers();
      const first = await begin(() => session().signOut());
      await act(() => vi.advanceTimersByTimeAsync(500));
      const second = await begin(() => session().signOut());

      await act(() => vi.advanceTimersByTimeAsync(1_499));
      expect(server.asked()).not.toContain("/csrf");
      await act(async () => {
        await vi.advanceTimersByTimeAsync(501);
        await Promise.all([...first, ...second]);
      });

      expect(screen.getByText("unauthenticated")).toBeTruthy();
    });
  });

  it("leaves no timer behind when the read it waited for ends in time", async () => {
    const quick = backend();
    const session = await open(quick);
    const read = await beginRead(quick, session);
    vi.useFakeTimers();
    const out = await begin(() => session().signOut());
    expect(vi.getTimerCount()).toBe(1);

    await act(async () => {
      quick.answerHeld();
      await Promise.all([...read, ...out]);
    });

    expect(vi.getTimerCount()).toBe(0);
  });

  describe("a sign-out that fails after it stopped a read", () => {
    const refused = (): Promise<void> => Promise.reject(new Error("The phone did not forget"));

    it.each([
      ["the request", undefined, "Network request failed"],
      ["the app's own forgetting", refused, "The phone did not forget"],
    ])("leaves the person on the screen when %s fails and nothing answers", async (_what, forget, reason) => {
      const offline = backend();
      const session = await open(offline, forget);
      const read = await beginRead(offline, session);
      offline.fail("/csrf");
      offline.fail("/session");

      await outlast(async () => {
        await expect(session().signOut()).rejects.toThrow(reason);
        await Promise.all(read);
      });

      expect(reads(offline)).toBe(3);
      expect(screen.getByText("ana")).toBeTruthy();
      expect(session().status).toBe("authenticated");
    });

    it("shows nobody when that read was the first one and nothing answers", async () => {
      const server = backend();
      server.hold("/session");
      const [session] = await openAll(Said, server, { first: "loading" });
      server.fail("/csrf");
      server.fail("/session");

      await outlast(() => expect(session?.().signOut()).rejects.toThrow("Network request failed"));

      expect(await screen.findByText("unauthenticated")).toBeTruthy();
    });
  });

  describe("a sign-out beside another provider of the same client", () => {
    it("keeps the person in both when it fails", async () => {
      const server = backend();
      const [first, second] = await openAll(Said, server, { providers: 2 });
      const read = await beginRead(server, second as () => SessionContextValue);
      server.fail("/csrf");

      await outlast(async () => {
        await expect(first?.().signOut()).rejects.toThrow("Network request failed");
        await Promise.all(read);
      });

      expect(screen.getAllByText("ana")).toHaveLength(2);
    });

    it.each([
      ["shows the person in both when it fails", true, "ana"],
      ["shows nobody in either when it ends", false, "unauthenticated"],
    ])("%s, on the first load too", async (_what, fails, shown) => {
      const server = backend();
      server.hold("/session");
      const [first] = await openAll(Said, server, { first: "loading", providers: 2 });
      server.letGo("/session");
      if (fails) server.fail("/csrf");

      await outlast(async () => first?.().signOut().catch(() => undefined));

      await waitFor(() => expect(screen.getAllByText(shown)).toHaveLength(2));
    });
  });
}
