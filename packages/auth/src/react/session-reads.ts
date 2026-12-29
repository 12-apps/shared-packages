import { useCallback, useEffect, useState } from "react";

/** How long a sign-out waits for the open reads, and a read for the sign-outs that run. */
const WAIT_MS = 2_000;

function atMost(wait: Promise<unknown>): Promise<unknown> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const bound = new Promise<void>((resolve) => {
    timer = setTimeout(resolve, WAIT_MS);
  });
  return Promise.race([wait, bound]).finally(() => clearTimeout(timer));
}

/** A sign-out that is running. `ended` once only the read that shows its result is left. */
interface Leaving {
  ended: boolean;
}

/** What a read came to: an answer, no answer (`undefined`), or stopped by a sign-out. */
type Outcome<T> = { stopped: true } | { stopped: false; answer: T | null | undefined };

/**
 * The session reads still open, and the sign-outs that end them.
 *
 * Every answer to a read renews the session, so a read must never outlive a
 * sign-out. A sign-out therefore lets the open ones finish before its request
 * goes out (one that is stopped may still store its cookie), and no read starts
 * while any sign-out is running. Both waits are bounded: a request that hangs
 * holds neither the sign-out nor a later sign-in.
 */
export function sessionReads() {
  const open = new Map<Promise<unknown>, AbortController>();
  const running = new Set<Leaving>();
  const waiting = new Set<() => void>();

  /** Is a sign-out in the way? The last read of one (`own`) waits only for the requests of the others. */
  const blocked = (own?: Leaving): boolean =>
    [...running].some((other) => (own ? other !== own && !other.ended : true));
  const lookAgain = (): void => waiting.forEach((look) => look());

  /**
   * Call `start` once no sign-out is in the way, or once the one bound is over.
   * It runs in the same tick as the look that let it, so none can slip between.
   */
  const inTurn = <T>(start: () => Promise<T>, own?: Leaving): Promise<T> => {
    if (!blocked(own)) return start();
    return new Promise((resolve) => {
      const go = (): void => {
        clearTimeout(timer);
        waiting.delete(look);
        resolve(start());
      };
      const look = (): void => {
        if (!blocked(own)) go();
      };
      const timer = setTimeout(go, WAIT_MS);
      waiting.add(look);
    });
  };

  /** Start a read now. It is over when it answers, fails or is stopped. */
  const start = async <T>(read: (signal: AbortSignal) => Promise<T | null>): Promise<Outcome<T>> => {
    const stop = new AbortController();
    const stopped = new Promise<undefined>((resolve) => {
      stop.signal.addEventListener("abort", () => resolve(undefined));
    });
    const settled = read(stop.signal).catch(() => undefined);
    open.set(settled, stop);
    void settled.then(() => open.delete(settled));
    const answer = await Promise.race([settled, stopped]);
    return stop.signal.aborted ? { stopped: true } : { stopped: false, answer };
  };

  const abortOpen = (): void => open.forEach((stop) => stop.abort());

  /** Let the open reads finish, and stop the ones still open when the wait is over. */
  const drain = async (): Promise<void> => {
    if (open.size === 0) return;
    await atMost(Promise.all(open.keys()));
    abortOpen();
    open.clear();
  };

  /**
   * Run a sign-out with no read open around it. It calls `ended` once its
   * request is over, before its own last read: a read open by then ran beside
   * the request, so its answer is not worth the wait and it is stopped at once.
   */
  const leave = async (signOut: (own: Leaving, ended: () => Promise<void>) => Promise<unknown>): Promise<void> => {
    const own: Leaving = { ended: false };
    running.add(own);
    try {
      await drain();
      await signOut(own, async () => {
        abortOpen();
        await drain();
        own.ended = true;
        lookAgain();
      });
    } finally {
      running.delete(own);
      lookAgain();
    }
  };

  return { inTurn, start, leave };
}

/**
 * How one provider reads the session. `show` gets what to put on the screen.
 *
 * Reads can overlap (one from before a sign-in, one after), so an answer older
 * than the one on screen is dropped. A read that fails shows nobody but is no
 * answer: an older one still counts. A read a sign-out stopped says nothing: it
 * is asked again once that is over, unless the provider has read since. When
 * that one fails too, `show` gets `undefined`: the screen stays as it was.
 */
function sessionReader<T>(
  reads: ReturnType<typeof sessionReads>,
  fetchSession: (signal: AbortSignal) => Promise<T | null>,
  show: (session: T | null | undefined) => void,
) {
  let started = 0;
  let shown = 0;
  let latest: Promise<T | null> = Promise.resolve(null);

  const readNow = (own?: Leaving, again = false): Promise<T | null> => {
    started += 1;
    const read = started;
    const afterStop = (): Promise<T | null> => (!own && started > read ? latest : readNow(own, true));
    const asked = reads.start(fetchSession).then((outcome) => {
      if (outcome.stopped) return reads.inTurn(afterStop, own);
      const { answer } = outcome;
      if (read > shown) {
        if (answer !== undefined) shown = read;
        show(again && !own ? answer : (answer ?? null));
      }
      return answer ?? null;
    });
    latest = asked;
    return asked;
  };

  return (own?: Leaving): Promise<T | null> => reads.inTurn(() => readNow(own), own);
}

/** Who is signed in, how to read it again, and how to sign out around the reads. */
export function useSessionReads<T>(
  reads: ReturnType<typeof sessionReads>,
  fetchSession: (signal: AbortSignal) => Promise<T | null>,
) {
  const [session, setSession] = useState<T | null>(null);
  const [status, setStatus] = useState<"loading" | "authenticated" | "unauthenticated">("loading");
  const [read] = useState(() =>
    sessionReader(reads, fetchSession, (next) => {
      if (next === undefined) {
        // Nobody was on the screen yet: a first read that fails ends the wait.
        setStatus((now) => (now === "loading" ? "unauthenticated" : now));
        return;
      }
      setSession(next);
      setStatus(next ? "authenticated" : "unauthenticated");
    }),
  );

  const readSession = useCallback(() => read(), [read]);
  const refresh = useCallback(async () => {
    await read();
  }, [read]);

  /** End the session with `end`, which gets the read that shows the result. */
  const signOutWith = useCallback(
    (end: (readAfter: () => Promise<T | null>) => Promise<unknown>) =>
      reads.leave((own, ended) =>
        end(async () => {
          await ended();
          return read(own);
        }),
      ),
    [reads, read],
  );

  useEffect(() => {
    void refresh();
  }, [refresh]);

  return { session, status, readSession, refresh, signOutWith };
}
