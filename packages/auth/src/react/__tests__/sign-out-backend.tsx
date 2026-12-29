import { act, render, screen } from "@testing-library/react";
import type { JSX } from "react";

import { createSessionAuth, type SessionContextValue } from "../session";

const API = "https://api.example.com/api/auth";

interface Held {
  route: string;
  answer: () => void;
  fail: () => void;
}

/**
 * A backend that renews the session on every `/session` answer, and a browser
 * that keeps the cookie. A held request is answered when the test says so.
 * With `deaf`, the `fetch` goes on after it is told to stop, as a host's may.
 */
export function backend({ deaf = false }: { deaf?: boolean } = {}) {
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
      held.push({
        route,
        answer: () => (stopped() ? undefined : resolve(respond(route, user))),
        fail: () => reject(new TypeError("Network request failed")),
      });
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
    /** The held requests of one route, in the order they were asked. */
    heldOn: (route: string) => held.filter((request) => request.route === route),
    fail: (route: string) => void down.add(route),
  };
}

export type Backend = ReturnType<typeof backend>;

/** One line of text on the screen: the page's own element, or the phone's. */
export type Drawn = (props: { children: string }) => JSX.Element;

interface Opened {
  first?: string;
  providers?: number;
  forgetSignIn?: () => Promise<void>;
}

/** Draw one client's providers, and give back how to reach the session of each. */
export async function openAll(
  Said: Drawn,
  server: Backend,
  { first = "ana", providers = 1, forgetSignIn }: Opened = {},
): Promise<(() => SessionContextValue)[]> {
  const auth = createSessionAuth({
    basePath: API,
    fetchImpl: server.fetchImpl,
    ...(forgetSignIn ? { forgetSignIn } : {}),
  });
  const seen: SessionContextValue[] = [];
  function Probe({ at }: { at: number }) {
    const value = auth.useSession();
    seen[at] = value;
    return <Said>{String((value.session?.user as { id?: string } | undefined)?.id ?? value.status)}</Said>;
  }
  const all = Array.from({ length: providers }, (_, at) => at);
  render(
    <>
      {all.map((at) => (
        <auth.SessionProvider key={at}>
          <Probe at={at} />
        </auth.SessionProvider>
      ))}
    </>,
  );
  await screen.findAllByText(first);
  return all.map((at) => () => seen[at] as SessionContextValue);
}

/** Start something that is not over yet: a promise in a list is not awaited. */
export async function begin(run: () => Promise<void>): Promise<Promise<void>[]> {
  const begun: Promise<void>[] = [];
  await act(async () => {
    begun.push(run());
  });
  return begun;
}

/** What a reload would find: the late answers in, then a fresh read. */
export async function readAgain(server: Backend, session: () => SessionContextValue): Promise<void> {
  server.letGo("/session");
  await act(async () => server.answerHeld());
  await act(() => session().refresh());
}
