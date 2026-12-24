import { afterEach, describe, expect, it, vi } from "vitest";

import { createCnpjLookup } from "../index";

const CNPJ = "11222333000181";
const HOUR_MS = 60 * 60 * 1_000;
type Config = Parameters<typeof createCnpjLookup>[0];
type Send = Config["fetch"];
type Answer = Awaited<ReturnType<Send>>;

const RECORD = { cnpj: CNPJ, razao_social: "OPEN KNOWLEDGE BRASIL" };

const answer = (status: number, body: unknown): Answer => ({
  ok: status >= 200 && status < 300,
  status,
  json: async () => body,
});
const company: Send = async () => answer(200, RECORD);
const noRecord: Send = async () => answer(404, { message: "not found" });

/** A lookup whose registry does `first` once, then has the company. */
function failingOnce(first: Send) {
  const send = vi.fn<Send>(company).mockImplementationOnce(first);
  return { send, ...createCnpjLookup({ fetch: send, userAgent: "example/1.0", respell: async () => null }) };
}

afterEach(() => {
  vi.useRealTimers();
});

describe("a provider failure", () => {
  it.each<[string, Send]>([
    ["a server error", async () => answer(500, {})],
    ["an unavailable provider", async () => answer(503, {})],
    ["a rate limit", async () => answer(429, {})],
    ["a refusal that is not a 404", async () => answer(403, {})],
    ["a network error", async () => Promise.reject(new Error("offline"))],
    ["a body that is not JSON", async () => ({ ok: true, status: 200, json: async () => Promise.reject(new SyntaxError("bad")) })],
    ["a 200 with no document", async () => answer(200, { razao_social: "X" })],
    ["an empty 200", async () => answer(200, null)],
    ["a miss from a transport with no status", async () => ({ ok: false, json: async () => ({}) })],
  ])("is not cached: %s", async (_name, first) => {
    const { send, lookupCnpj } = failingOnce(first);

    expect(await lookupCnpj(CNPJ)).toBeNull();
    expect(await lookupCnpj(CNPJ)).toMatchObject({ legalName: "OPEN KNOWLEDGE BRASIL" });
    expect(send).toHaveBeenCalledTimes(2);
  });

  it("is not cached: a timeout", async () => {
    vi.useFakeTimers();
    const { send, lookupCnpj } = failingOnce(
      (_url, { signal }) => new Promise((_resolve, reject) => signal.addEventListener("abort", () => reject(new Error("aborted")))),
    );

    const first = lookupCnpj(CNPJ);
    await vi.advanceTimersByTimeAsync(4_000);

    expect(await first).toBeNull();
    expect(await lookupCnpj(CNPJ)).toMatchObject({ taxId: CNPJ });
    expect(send).toHaveBeenCalledTimes(2);
  });

  it("is shared by the lookups made while it is in flight", async () => {
    const { send, lookupCnpj } = failingOnce(async () => answer(503, {}));

    expect(await Promise.all([lookupCnpj(CNPJ), lookupCnpj(CNPJ)])).toEqual([null, null]);
    expect(send).toHaveBeenCalledTimes(1);
    expect(await lookupCnpj(CNPJ)).toMatchObject({ taxId: CNPJ });
    expect(send).toHaveBeenCalledTimes(2);
  });
});

describe("the legal name during a failure", () => {
  it("answers null, and asks again", async () => {
    const { send, lookupCnpjLegalName } = failingOnce(async () => answer(503, {}));

    expect(await lookupCnpjLegalName(CNPJ)).toBeNull();
    expect(await lookupCnpjLegalName(CNPJ)).toBe("OPEN KNOWLEDGE BRASIL");
    expect(send).toHaveBeenCalledTimes(2);
  });
});

describe("a 200 whose json() resolves undefined", () => {
  it.each(["lookupCnpj", "lookupCnpjLegalName"] as const)("is a failure to %s: null, then asked again", async (lookup) => {
    const { send, ...lookups } = failingOnce(async () => answer(200, undefined));

    expect(await lookups[lookup](CNPJ)).toBeNull();
    expect(await lookups[lookup](CNPJ)).not.toBeNull();
    expect(send).toHaveBeenCalledTimes(2);
  });
});

describe("an ok answer", () => {
  it.each(["lookupCnpj", "lookupCnpjLegalName"] as const)("is read by %s whatever its status says", async (lookup) => {
    const { [lookup]: ask } = failingOnce(async () => ({ ...answer(200, RECORD), status: 404 }));

    expect(await ask(CNPJ)).not.toBeNull();
  });
});

describe("no record at the registry", () => {
  it("is kept for an hour, then asked again", async () => {
    vi.useFakeTimers();
    const { send, lookupCnpj } = failingOnce(noRecord);

    expect(await lookupCnpj(CNPJ)).toBeNull();
    await vi.advanceTimersByTimeAsync(HOUR_MS);
    expect(await lookupCnpj(CNPJ)).toBeNull();
    expect(send).toHaveBeenCalledTimes(1);

    await vi.advanceTimersByTimeAsync(1);
    expect(await lookupCnpj(CNPJ)).toMatchObject({ taxId: CNPJ });
    expect(send).toHaveBeenCalledTimes(2);
  });
});

describe("a respell port that rejects", () => {
  it("is the caller's error, never a company not found, and is not cached", async () => {
    const send = vi.fn<Send>(async () => answer(200, { ...RECORD, cep: "01310100" }));
    const respell = vi.fn<Config["respell"]>(async () => null).mockRejectedValueOnce(new Error("port broke"));
    const { lookupCnpj } = createCnpjLookup({ fetch: send, userAgent: "example/1.0", respell });

    await expect(lookupCnpj(CNPJ)).rejects.toThrow("port broke");
    expect(await lookupCnpj(CNPJ)).toMatchObject({ taxId: CNPJ });
  });
});
