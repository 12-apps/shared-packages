/* eslint-disable test-flakiness/no-test-isolation --
   each case builds its own lookup (and its own cache) through
   `createInboxLookup`; nothing is shared between cases. */
import { promises as dnsPromises } from "node:dns";
import { afterEach, describe, expect, it, vi } from "vitest";

import { createEmailCredentials } from "../../email-credentials";
import { FakeHost } from "../../email-credentials/__tests__/fake-host";
import { mountEmailAuth } from "../../hono/mount";
import { hashPassword } from "../../password";
import { createInboxLookup, inboxHostOfMx } from "../inbox-host";
import { PT_BR_MESSAGES } from "../pt-BR";

// No case reaches the network: the system resolver answers every MX query the
// way the cloud containers' egress does — an empty ENODATA.
// `systemCode` lets a case play a resolver that could not ask at all.
const systemAnswer = vi.hoisted(() => ({ code: "ENODATA" }));
vi.mock("node:dns", async (importOriginal) => {
  const actual = await importOriginal<typeof import("node:dns")>();
  class Resolver {
    resolveMx(): Promise<never> {
      const { code } = systemAnswer;
      return Promise.reject(Object.assign(new Error(`queryMx ${code}`), { code }));
    }
  }
  const promises = { ...actual.promises, Resolver };
  return { ...actual, promises, default: { ...actual, promises } };
});

/**
 * The webmail read off a sign-up's MX records (FUT-3806 follow-up): the table,
 * the cap, the cache, and the one property the sign-up must keep — the answer
 * is the domain's, so a taken and a free address get the same.
 */

afterEach(() => {
  systemAnswer.code = "ENODATA";
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("inboxHostOfMx", () => {
  it.each([
    [["mx1.titan.email.", "mx2.titan.email."], "titan"],
    [["aspmx.l.google.com"], "google"],
    [["alt1.aspmx.l.googlemail.com"], "google"],
    [["paladira-com.mail.protection.outlook.com"], "microsoft"],
    [["smtpin.zoho.com"], "zoho"],
    [["mta5.am0.yahoodns.net"], "yahoo"],
    [["mx01.mail.icloud.com"], "icloud"],
    [["mail.protonmail.ch"], "proton"],
    [["mx.core.locaweb.com.br."], "locaweb"],
    [["MX1.TITAN.EMAIL"], "titan"],
  ])("names %j as %s", (hosts, expected) => {
    expect(inboxHostOfMx(hosts)).toBe(expected);
  });

  it("knows nobody else, and never a look-alike", () => {
    expect(inboxHostOfMx(["mx.kinghost.net"])).toBeNull();
    expect(inboxHostOfMx(["mx.zoho.eu"])).toBeNull();
    expect(inboxHostOfMx(["evilgoogle.com"])).toBeNull();
    expect(inboxHostOfMx(["google.com.attacker.net"])).toBeNull();
    expect(inboxHostOfMx([])).toBeNull();
  });

  it("judges by the first host it is handed, the highest priority", () => {
    expect(inboxHostOfMx(["mx1.titan.email", "aspmx.l.google.com"])).toBe("titan");
  });
});

describe("createInboxLookup", () => {
  it("reads the domain's MX and caches the answer per domain", async () => {
    const resolveMx = vi.fn(async () => ["mx1.titan.email."]);
    const lookup = createInboxLookup({ resolveMx });
    expect(await lookup("thom@paladira.com")).toBe("titan");
    expect(await lookup("ana@PALADIRA.com")).toBe("titan");
    expect(resolveMx).toHaveBeenCalledTimes(1);
    expect(resolveMx).toHaveBeenCalledWith("paladira.com");
  });

  it("asks nobody for a public domain the screen names itself", async () => {
    const resolveMx = vi.fn(async () => ["mx.example"]);
    const lookup = createInboxLookup({ resolveMx });
    expect(await lookup("ana@gmail.com")).toBeNull();
    expect(await lookup("ana@hotmail.com.br")).toBeNull();
    expect(await lookup("ana@aol.com")).toBeNull();
    expect(resolveMx).not.toHaveBeenCalled();
  });

  it("asks nobody for a reserved or malformed domain", async () => {
    const resolveMx = vi.fn(async () => ["mx1.titan.email"]);
    const lookup = createInboxLookup({ resolveMx });
    for (const email of [
      "ana@example.test",
      "ana@mail.example.com",
      "ana@localhost",
      "ana@[127.0.0.1]",
      "ana@-bad-.com",
      "not-an-address",
      "a@b@c.com",
    ]) {
      expect(await lookup(email)).toBeNull();
    }
    expect(resolveMx).not.toHaveBeenCalled();
  });

  it("gives up at the cap, and remembers that only briefly", async () => {
    vi.useFakeTimers();
    try {
      const resolveMx = vi.fn(() => new Promise<string[]>(() => {}));
      const lookup = createInboxLookup({ resolveMx, timeoutMs: 50, ttlMs: 60 * 60 * 1000 });
      const answer = lookup("ana@slow.com.br");
      await vi.advanceTimersByTimeAsync(50);
      expect(await answer).toBeNull();
      expect(await lookup("bia@slow.com.br")).toBeNull();
      expect(resolveMx).toHaveBeenCalledTimes(1);
      await vi.advanceTimersByTimeAsync(5 * 60 * 1000 + 1);
      void lookup("caio@slow.com.br");
      await vi.advanceTimersByTimeAsync(0);
      expect(resolveMx).toHaveBeenCalledTimes(2);
    } finally {
      vi.useRealTimers();
    }
  });

  it("answers null when the resolver throws", async () => {
    const lookup = createInboxLookup({ resolveMx: async () => Promise.reject(new Error("ENOTFOUND")) });
    expect(await lookup("ana@nowhere.com.br")).toBeNull();
  });

  it("asks once for sign-ups at one domain in the same instant", async () => {
    // The answer is held until both sign-ups have asked.
    const gate: { release?: (hosts: string[]) => void } = {};
    const resolveMx = vi.fn(
      () =>
        new Promise<string[]>((resolve) => {
          gate.release = resolve;
        }),
    );
    const lookup = createInboxLookup({ resolveMx });
    const both = Promise.all([lookup("a@paladira.com"), lookup("b@paladira.com")]);
    await vi.waitFor(() => expect(gate.release).toBeDefined());
    gate.release?.(["mx1.titan.email"]);
    expect(await both).toEqual(["titan", "titan"]);
    expect(resolveMx).toHaveBeenCalledTimes(1);
  });

  it("never rejects, even when the resolver throws before it returns a promise", async () => {
    const lookup = createInboxLookup({
      resolveMx: () => {
        throw new Error("boom");
      },
    });
    expect(await lookup("ana@paladira.com")).toBeNull();
  });

  it("drops the oldest domain past the cache's size", async () => {
    const resolveMx = vi.fn(async () => ["mx1.titan.email"]);
    const lookup = createInboxLookup({ resolveMx, maxEntries: 2 });
    await lookup("a@one.com");
    await lookup("a@two.com");
    await lookup("a@three.com");
    await lookup("a@one.com");
    expect(resolveMx).toHaveBeenCalledTimes(4);
  });
});

describe("the sign-up answer", () => {
  async function post(email: string) {
    const host = new FakeHost();
    host.withUser({ email: "ana@paladira.com", passwordHash: await hashPassword("uma senha boa 42") });
    const credentials = createEmailCredentials({
      store: host,
      mailer: host,
      settings: { enabled: true, requireEmailVerification: true },
      appUrl: "https://app.example.com",
    });
    const { POST } = mountEmailAuth({
      path: "/api/auth/email",
      credentials,
      messages: PT_BR_MESSAGES,
      resolveUserId: () => null,
      inboxLookup: { resolveMx: async () => ["mx1.titan.email."] },
    });
    const response = await POST(
      new Request("http://host/api/auth/email/signup", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email, password: "outra senha 7" }),
      }),
    );
    return { status: response.status, body: (await response.json()) as unknown };
  }

  it("carries the domain's webmail, the same for a taken and a free address", async () => {
    const taken = await post("ana@paladira.com");
    const free = await post("bia@paladira.com");
    expect(taken).toEqual(free);
    expect(taken.body).toEqual({ data: { status: "verification-sent", inbox: "titan" } });
  });

  it("carries nothing when the host has not switched the lookup on", async () => {
    const host = new FakeHost();
    const credentials = createEmailCredentials({
      store: host,
      mailer: host,
      settings: { enabled: true, requireEmailVerification: true },
      appUrl: "https://app.example.com",
    });
    const { POST } = mountEmailAuth({
      path: "/api/auth/email",
      credentials,
      messages: PT_BR_MESSAGES,
      resolveUserId: () => null,
    });
    const response = await POST(
      new Request("http://host/api/auth/email/signup", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email: "bia@paladira.com", password: "outra senha 7" }),
      }),
    );
    expect(await response.json()).toEqual({ data: { status: "verification-sent" } });
  });
});

describe("the default resolver's DNS-over-HTTPS fallback", () => {
  it("asks the configured endpoint for the domain only, and reads its answer by priority", async () => {
    const fetchMock = vi.fn(async (_url: string, _init?: RequestInit) =>
      Response.json({
        Answer: [
          { type: 15, data: "20 mx2.titan.email." },
          { type: 15, data: "10 mx1.titan.email." },
        ],
      }),
    );
    vi.stubGlobal("fetch", fetchMock);
    // The (mocked) system resolver has no answer, so the lookup falls through.
    const lookup = createInboxLookup({ dohUrl: "https://doh.example.net/resolve", timeoutMs: 2000 });
    expect(await lookup("thom@paladira.com")).toBe("titan");
    const url = String(fetchMock.mock.calls[0]?.[0]);
    expect(url).toBe("https://doh.example.net/resolve?name=paladira.com&type=MX");
    expect(url).not.toContain("thom");
  });

  it("keeps a failed fallback only briefly, not as an hour of no webmail", async () => {
    vi.useFakeTimers();
    try {
      const fetchMock = vi.fn(async (_url: string, _init?: RequestInit) => new Response("busy", { status: 503 }));
      vi.stubGlobal("fetch", fetchMock);
      const lookup = createInboxLookup({ dohUrl: "https://doh.example.net/resolve" });
      expect(await lookup("a@paladira.com")).toBeNull();
      expect(await lookup("b@paladira.com")).toBeNull();
      expect(fetchMock).toHaveBeenCalledTimes(1);
      await vi.advanceTimersByTimeAsync(5 * 60 * 1000 + 1);
      fetchMock.mockImplementation(async () => Response.json({ Answer: [{ type: 15, data: "10 mx1.titan.email." }] }));
      expect(await lookup("c@paladira.com")).toBe("titan");
    } finally {
      vi.useRealTimers();
    }
  });

  it("keeps a system resolver that could not answer only briefly", async () => {
    vi.useFakeTimers();
    try {
      const resolveMxSpy = vi.spyOn(dnsPromises.Resolver.prototype, "resolveMx");
      systemAnswer.code = "ETIMEOUT";
      const lookup = createInboxLookup({});
      expect(await lookup("a@paladira.com")).toBeNull();
      expect(await lookup("b@paladira.com")).toBeNull();
      expect(resolveMxSpy).toHaveBeenCalledTimes(1);
      // Past five minutes it asks again; a real "no MX" is then kept for the hour.
      systemAnswer.code = "ENODATA";
      await vi.advanceTimersByTimeAsync(5 * 60 * 1000 + 1);
      expect(await lookup("c@paladira.com")).toBeNull();
      expect(resolveMxSpy).toHaveBeenCalledTimes(2);
      await vi.advanceTimersByTimeAsync(30 * 60 * 1000);
      expect(await lookup("d@paladira.com")).toBeNull();
      expect(resolveMxSpy).toHaveBeenCalledTimes(2);
    } finally {
      vi.useRealTimers();
    }
  });

  it("asks through the host's fetch when one is given, with the same request", async () => {
    const answer = { Answer: [{ type: 15, data: "20 mx2.titan.email." }, { type: 15, data: "10 mx1.titan.email." }] };
    const globalFetch = vi.fn(async (_url: string, _init?: RequestInit) => Response.json(answer));
    const hostFetch = vi.fn(async (_url: string, _init?: RequestInit) => Response.json(answer));
    vi.stubGlobal("fetch", globalFetch);
    const viaGlobal = createInboxLookup({ dohUrl: "https://doh.example.net/resolve", timeoutMs: 2000 });
    const viaHost = createInboxLookup({
      dohUrl: "https://doh.example.net/resolve",
      timeoutMs: 2000,
      fetch: hostFetch as unknown as typeof fetch,
    });
    expect(await viaHost("thom@paladira.com")).toBe(await viaGlobal("thom@paladira.com"));
    expect(globalFetch).toHaveBeenCalledTimes(1);
    expect(hostFetch).toHaveBeenCalledTimes(1);
    const [hostUrl, hostInit] = hostFetch.mock.calls[0] ?? [];
    const [globalUrl, globalInit] = globalFetch.mock.calls[0] ?? [];
    expect(hostUrl).toBe("https://doh.example.net/resolve?name=paladira.com&type=MX");
    expect(hostUrl).toBe(globalUrl);
    expect(hostInit?.headers).toEqual({ accept: "application/dns-json" });
    expect(hostInit?.headers).toEqual(globalInit?.headers);
    expect(hostInit?.signal).toBeInstanceOf(AbortSignal);
  });

  it("reads the host fetch's answer as the MX list, by priority", async () => {
    // Microsoft is named first by priority even though Titan is listed first.
    const hostFetch = vi.fn(async () =>
      Response.json({
        Answer: [
          { type: 15, data: "20 mx1.titan.email." },
          { type: 15, data: "10 paladira-com.mail.protection.outlook.com." },
        ],
      }),
    );
    const lookup = createInboxLookup({ dohUrl: "https://doh.example.net/resolve", fetch: hostFetch as unknown as typeof fetch });
    expect(await lookup("thom@paladira.com")).toBe("microsoft");
  });

  it("keeps a host fetch's refusal only briefly, as the global one's", async () => {
    vi.useFakeTimers();
    try {
      const hostFetch = vi.fn(async (_url: string, _init?: RequestInit) => new Response("busy", { status: 503 }));
      const lookup = createInboxLookup({
        dohUrl: "https://doh.example.net/resolve",
        fetch: hostFetch as unknown as typeof fetch,
      });
      expect(await lookup("a@paladira.com")).toBeNull();
      expect(await lookup("b@paladira.com")).toBeNull();
      expect(hostFetch).toHaveBeenCalledTimes(1);
      await vi.advanceTimersByTimeAsync(5 * 60 * 1000 + 1);
      hostFetch.mockImplementation(async () => Response.json({ Answer: [{ type: 15, data: "10 mx1.titan.email." }] }));
      expect(await lookup("c@paladira.com")).toBe("titan");
    } finally {
      vi.useRealTimers();
    }
  });

  it("does not ask any endpoint unless the host names one", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const lookup = createInboxLookup({ timeoutMs: 500 });
    await lookup("thom@paladira.com");
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
