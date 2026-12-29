import { act, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { SessionContextValue } from "../session";
import { backend, begin, openAll, type Backend, type Drawn } from "./sign-out-backend";

/** Which reads may be open beside a sign-out, and how many are asked once it is over. */
export function describeSignOutGate(Said: Drawn): void {
  const open = async (server: Backend): Promise<() => SessionContextValue> => {
    const [session] = await openAll(Said, server);
    return session as () => SessionContextValue;
  };

  const readsAsked = (server: Backend): number => server.asked().filter((route) => route === "/session").length;

  afterEach(() => {
    vi.useRealTimers();
  });

  describe("the reads around a sign-out", () => {
    it("the last read of one sign-out does not start beside the request of another", async () => {
      const server = backend();
      const session = await open(server);
      server.hold("/signout");
      const first = await begin(() => session().signOut());
      const second = await begin(() => session().signOut());
      expect(server.heldOn("/signout")).toHaveLength(2);

      await act(async () => server.heldOn("/signout")[0]?.answer());
      expect(readsAsked(server)).toBe(1);
      await act(async () => {
        server.heldOn("/signout")[1]?.answer();
        await Promise.all([...first, ...second]);
      });

      expect(readsAsked(server)).toBe(3);
      expect(screen.getByText("unauthenticated")).toBeTruthy();
    });

    it("a read open beside a sign-out that hung is stopped when that one ends, with no wait", async () => {
      const server = backend();
      const session = await open(server);
      server.hold("/signout");
      vi.useFakeTimers();
      const signedOut = vi.fn();
      await begin(() => session().signOut().then(signedOut));
      server.hold("/session");
      await begin(() => session().refresh());
      await act(() => vi.advanceTimersByTimeAsync(2_000));
      expect(server.heldOn("/session")).toHaveLength(1);
      server.letGo("/session");

      await act(async () => {
        server.heldOn("/signout")[0]?.answer();
        await vi.advanceTimersByTimeAsync(0);
      });

      expect(signedOut).toHaveBeenCalledTimes(1);
      expect(screen.getByText("unauthenticated")).toBeTruthy();
    });

    it("a read it stopped is not asked again when the sign-out itself has read since", async () => {
      const server = backend();
      const session = await open(server);
      server.hold("/session");
      const stopped = await begin(() => session().refresh());
      server.letGo("/session");
      vi.useFakeTimers();

      await act(async () => {
        const out = session().signOut();
        await vi.advanceTimersByTimeAsync(2_000);
        await Promise.all([out, ...stopped]);
      });

      expect(server.asked()).toEqual(["/session", "/session", "/csrf", "/signout", "/session"]);
      expect(screen.getByText("unauthenticated")).toBeTruthy();
    });
  });
}
