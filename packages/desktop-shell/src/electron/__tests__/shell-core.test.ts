import type { Session } from "electron";
import { describe, expect, it } from "vitest";

import { createShellCore } from "../shell-core";
import { buildTrayMenu, type TrayCopy } from "../tray-menu";
import type { WindowManager } from "../windows";

/**
 * One session, or none.
 *
 * The shell watches a cookie jar and makes requests, and both have to come
 * from the SAME Electron session or the agent signs in and then behaves as
 * though it had not. That failure is silent in both directions: the jar says
 * `signed-in`, so the tray is green and the app starts its work; every request
 * 401s, and `guardSession` reads each one as "the session went away" and asks
 * the watch to re-read the jar — which still holds a live cookie. The loop
 * spins for ever reporting health.
 *
 * `shellSession.fetch` is what makes the two agree. `net.fetch` is bound to the
 * DEFAULT session and was what shipped in 1.0.0 and 1.0.1.
 *
 * Nothing here needs Electron: `shell-core` imports only the `Session` TYPE,
 * which is precisely because the session arrives as a port.
 */

/** A recording stand-in for the shell's partition. */
function fakeSession(calls: string[]): {
  session: Session;
  cookies: { holds: { name: string; value: string }[] };
} {
  const cookies = { holds: [] as { name: string; value: string }[] };
  const session = {
    fetch: (input: unknown) => {
      calls.push(String(input));
      return Promise.resolve(new Response("{}", { status: 200 }));
    },
    cookies: {
      get: () => Promise.resolve(cookies.holds),
      remove: () => Promise.resolve(),
      on: () => {},
      off: () => {},
    },
  } as unknown as Session;
  return { session, cookies };
}

const windows: WindowManager = {
  open: () => ({}) as never,
  hide: () => {},
  beginQuit: () => {},
};

function core(
  calls: string[],
  session: Session,
  extra: { paired?: () => boolean } = {},
): ReturnType<typeof createShellCore> {
  return createShellCore({
    ...extra,
    baseUrl: "https://shop.example.com",
    cookieName: "authjs.session-token",
    shellSession: session,
    windows,
    signInKey: "sign-in",
  });
}

describe("the shell's fetch", () => {
  it("goes through the session that holds the cookies, not the default one", async () => {
    const calls: string[] = [];
    const { session } = fakeSession(calls);
    // eslint-disable-next-line test-flakiness/no-unmocked-network -- `fakeSession` IS the mock; this call reaches a recording stub and no socket, and asserting WHICH fetch it reached is the whole point of the file
    await core(calls, session).context.fetch("https://shop.example.com/api/admin/tenants");
    expect(calls).toEqual(["https://shop.example.com/api/admin/tenants"]);
  });

  it("normalises a URL, which the session's fetch does not accept", async () => {
    // Passed through as an object it reaches the session with no `url` — a
    // request to the process's own base rather than an error anybody notices.
    const calls: string[] = [];
    const { session } = fakeSession(calls);
    await core(calls, session).context.fetch(new URL("https://shop.example.com/api/lojas"));
    expect(calls).toEqual(["https://shop.example.com/api/lojas"]);
  });

  it("watches the jar of that same session", async () => {
    const calls: string[] = [];
    const { session, cookies } = fakeSession(calls);
    const shell = core(calls, session);
    cookies.holds.push({ name: "authjs.session-token", value: "live" });
    await shell.watch.refresh();
    expect(shell.watch.state).toBe("signed-in");
  });
});

function painted(extra: { paired?: () => boolean } = {}): {
  shell: ReturnType<typeof createShellCore>;
  paints: string[];
  cookies: { holds: { name: string; value: string }[] };
} {
  const { session, cookies } = fakeSession([]);
  const shell = core([], session, extra);
  const paints: string[] = [];
  shell.onRender((status) => paints.push(status));
  return { shell, paints, cookies };
}

describe("a paired computer (a device credential, no account)", () => {
  it("starts paired when the host already holds the credential", () => {
    const run = painted({ paired: () => true });
    expect(run.shell.isPaired()).toBe(true);
  });

  it("shows the link and the fault the agent reports, not signed out", async () => {
    const run = painted();
    await run.shell.watch.refresh();
    run.shell.setPaired(true);
    run.shell.context.setLink("connected");
    run.shell.context.setLink("disconnected");
    run.shell.context.setFault("no-printer");
    run.shell.context.setFault(null);
    run.shell.context.setLink("connected");
    expect(run.paints).toEqual(["signed-out", "degraded", "paired", "degraded", "faulted", "degraded", "paired"]);
  });

  it("repaints on every setPaired, because the menu shape depends on it", () => {
    const run = painted();
    run.shell.update({ session: "signed-out", fault: "no-printer" });
    run.shell.setPaired(true);
    run.shell.setPaired(true);
    // The first paint is the account-less state; the next two are the same fault with the paired menu.
    expect(run.paints).toEqual(["signed-out", "faulted", "faulted"]);
  });

  it("goes back to signed out when the credential is revoked", async () => {
    const run = painted({ paired: () => true });
    await run.shell.watch.refresh();
    run.shell.setPaired(false);
    expect(run.paints.at(-1)).toBe("signed-out");
  });

  it("refresh() repaints the current status, so a host never rewrites autostart to repaint", () => {
    const run = painted({ paired: () => true });
    run.shell.refresh();
    expect(run.paints).toEqual([run.shell.status()]);
  });

  it("keeps a signed-in session online", async () => {
    const run = painted({ paired: () => true });
    run.cookies.holds.push({ name: "authjs.session-token", value: "live" });
    await run.shell.watch.refresh();
    run.shell.context.setLink("connected");
    expect(run.shell.status()).toBe("online");
  });
});

const menuCopy: TrayCopy = {
  status: {
    starting: "s",
    "signed-out": "out",
    faulted: "fault",
    connecting: "conn",
    online: "on",
    degraded: "deg",
    stopped: "stop",
    paired: "linked",
  },
  signIn: "sign-in",
  signOut: "sign-out",
  settings: "settings",
  startAtLogin: "at-login",
  quit: "quit",
};

/** The menu labels the tray controller would draw for this core, as shell.ts wires it. */
function menuLabels(shell: ReturnType<typeof createShellCore>): string[] {
  const noop = (): void => undefined;
  return buildTrayMenu({
    status: shell.status(),
    paired: shell.isPaired(),
    copy: menuCopy,
    autostartEnabled: false,
    actions: { signIn: noop, signOut: noop, settings: noop, toggleAutostart: noop, quit: noop },
  })
    .map((item) => item.label)
    .filter((label): label is string => label !== undefined);
}

/** A paired core whose account is signed in and whose link is up. */
async function pairedAndSignedIn(): Promise<ReturnType<typeof painted>> {
  const run = painted({ paired: () => true });
  run.cookies.holds.push({ name: "authjs.session-token", value: "live" });
  await run.shell.watch.refresh();
  run.shell.context.setLink("connected");
  return run;
}

describe("a paired computer with an account signed in", () => {
  it("keeps the account's menu, sign-out included", async () => {
    const run = await pairedAndSignedIn();
    expect(run.shell.status()).toBe("online");
    expect(run.shell.isPaired()).toBe(false);
    expect(menuLabels(run.shell)).toContain("sign-out");
  });

  it("drops to the paired tray, link kept, when the account session ends", async () => {
    const run = await pairedAndSignedIn();
    run.cookies.holds.length = 0;
    await run.shell.watch.refresh();
    expect(run.shell.status()).toBe("paired");
    expect(run.shell.isPaired()).toBe(true);
    expect(menuLabels(run.shell)).not.toContain("sign-out");
  });

  it("keeps a fault the agent reported when the account session ends", async () => {
    const run = await pairedAndSignedIn();
    run.shell.context.setFault("no-printer");
    run.cookies.holds.length = 0;
    await run.shell.watch.refresh();
    expect(run.shell.status()).toBe("faulted");
  });

  it("still clears the link and the fault on an unpaired computer", async () => {
    const run = painted();
    run.cookies.holds.push({ name: "authjs.session-token", value: "live" });
    await run.shell.watch.refresh();
    run.shell.context.setLink("connected");
    run.shell.context.setFault("no-printer");
    run.cookies.holds.length = 0;
    await run.shell.watch.refresh();
    run.shell.setPaired(true);
    // Wiped on sign-out: a later pairing starts from a disconnected link, no fault.
    expect(run.shell.status()).toBe("degraded");
  });
});

/**
 * A paired core that records, at every draw, the menu the tray would build
 * THEN — what the tray shows, not what `isPaired()` says at assert time.
 */
function drawn(): {
  shell: ReturnType<typeof createShellCore>;
  menus: string[][];
  cookies: { holds: { name: string; value: string }[] };
} {
  const { session, cookies } = fakeSession([]);
  const shell = core([], session, { paired: () => true });
  const menus: string[][] = [];
  shell.onRender(() => menus.push(menuLabels(shell)));
  return { shell, menus, cookies };
}

describe("the tray redraws when the session changes the menu but not the status", () => {
  it("drops sign-out when the session ends on a faulted paired computer", async () => {
    const run = drawn();
    run.cookies.holds.push({ name: "authjs.session-token", value: "live" });
    await run.shell.watch.refresh();
    run.shell.context.setFault("no-printer");
    expect(run.menus.at(-1)).toContain("sign-out");
    run.cookies.holds.length = 0;
    await run.shell.watch.refresh();
    expect(run.shell.status()).toBe("faulted");
    expect(run.menus.at(-1)).not.toContain("sign-out");
  });

  it("adds sign-out when a paired computer boots signed in while still connecting", async () => {
    const run = drawn();
    run.cookies.holds.push({ name: "authjs.session-token", value: "live" });
    // The tray's first draw comes before the watch has read the jar.
    run.shell.refresh();
    expect(run.menus.at(-1)).not.toContain("sign-out");
    await run.shell.watch.start();
    expect(run.shell.status()).toBe("connecting");
    expect(run.menus.at(-1)).toContain("sign-out");
    run.shell.watch.stop();
  });
});
