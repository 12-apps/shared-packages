import { useCallback, useEffect, useRef, useState } from "react";

/** How long a sign-out waits for a read whose `fetch` does not stop when told to. */
const LAST_READ_MS = 2_000;

function atMost(wait: Promise<unknown>): Promise<unknown> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const bound = new Promise<void>((resolve) => {
    timer = setTimeout(resolve, LAST_READ_MS);
  });
  return Promise.race([wait, bound]).finally(() => clearTimeout(timer));
}

/**
 * The session reads still open, and the sign-out that ends them.
 *
 * Every answer to a read renews the session, so a read must never outlive a
 * sign-out. The sign-out therefore stops the open ones before its request goes
 * out, and a read asked for meanwhile starts once it is over. Both waits are
 * bounded: a request that hangs holds neither the sign-out nor a later sign-in.
 */
export function sessionReads() {
  const open = new Map<Promise<unknown>, AbortController>();
  let leaving: Promise<unknown> | null = null;

  /** Start a read now. */
  const start = <T>(read: (signal: AbortSignal) => Promise<T>): Promise<T> => {
    const stop = new AbortController();
    const answer = read(stop.signal);
    open.set(answer, stop);
    return answer.finally(() => open.delete(answer));
  };

  /** Stop every open read, and say whether there was one. */
  const stopAll = async (): Promise<boolean> => {
    if (open.size === 0) return false;
    const stopped = [...open.keys()];
    for (const stop of open.values()) stop.abort();
    open.clear();
    await atMost(Promise.allSettled(stopped));
    return true;
  };

  /** Run a sign-out with no other read open around it. */
  const leave = (signOut: () => Promise<void>): Promise<void> => {
    const done = signOut().finally(() => {
      if (leaving === done) leaving = null;
    });
    leaving = done;
    return done;
  };

  /** Wait for the sign-out that is running, if there is one. */
  const afterLeaving = async (): Promise<void> => {
    if (leaving) await atMost(leaving.catch(() => undefined));
  };

  return { start, stopAll, leave, afterLeaving };
}

/**
 * Who is signed in, and how to read it again. Reads can overlap (one from
 * before a sign-in, one after), so an answer older than the one on screen is
 * dropped. A read that fails shows nobody but is no answer: an older one still
 * counts, unless it started before a sign-out, which voids it.
 */
export function useSessionReads<T>(
  reads: ReturnType<typeof sessionReads>,
  fetchSession: (signal: AbortSignal) => Promise<T | null>,
) {
  const [session, setSession] = useState<T | null>(null);
  const [status, setStatus] = useState<"loading" | "authenticated" | "unauthenticated">("loading");
  const started = useRef(0);
  const shown = useRef(0);

  const readNow = useCallback(async (): Promise<T | null> => {
    started.current += 1;
    const read = started.current;
    const answer = await reads.start(fetchSession).catch(() => undefined);
    const next = answer ?? null;
    if (read > shown.current) {
      if (answer !== undefined) shown.current = read;
      setSession(next);
      setStatus(next ? "authenticated" : "unauthenticated");
    }
    return next;
  }, [reads, fetchSession]);
  const readSession = useCallback(async () => {
    await reads.afterLeaving();
    return readNow();
  }, [reads, readNow]);
  const refresh = useCallback(async () => {
    await readSession();
  }, [readSession]);

  /** End the session with `end`, which gets the read that shows the result. */
  const signOutWith = useCallback(
    (end: (readAfter: () => Promise<T | null>) => Promise<unknown>) =>
      reads.leave(async () => {
        const voidReads = (): Promise<boolean> => {
          shown.current = started.current;
          return reads.stopAll();
        };
        const stopped = await voidReads();
        try {
          await end(async () => {
            await voidReads();
            return readNow();
          });
        } catch (error) {
          // Still signed in, and the read that would have said so was stopped.
          if (stopped) void readNow();
          throw error;
        }
      }),
    [reads, readNow],
  );

  useEffect(() => {
    void refresh();
  }, [refresh]);

  return { session, status, readSession, refresh, signOutWith };
}
