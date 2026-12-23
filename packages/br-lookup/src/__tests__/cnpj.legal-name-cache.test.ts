import { afterEach, describe, expect, it, vi } from "vitest";

import { createCnpjLookup } from "../index";

const CNPJ = "11222333000181";
const HOUR_MS = 60 * 60 * 1_000;

afterEach(() => {
  vi.useRealTimers();
});

describe("the legal name's cache", () => {
  it("keeps a name for an hour and asks the registry again after it", async () => {
    vi.useFakeTimers();
    let registered = "OPEN KNOWLEDGE BRASIL";
    const send = vi.fn(async () => ({ ok: true, json: async () => ({ cnpj: CNPJ, razao_social: registered }) }));
    const { lookupCnpjLegalName } = createCnpjLookup({
      fetch: send,
      userAgent: "example/1.0 (+https://example.test)",
      respell: async () => null,
    });

    expect(await lookupCnpjLegalName(CNPJ)).toBe("OPEN KNOWLEDGE BRASIL");
    registered = "REDE PELO CONHECIMENTO LIVRE";

    await vi.advanceTimersByTimeAsync(HOUR_MS);
    expect(await lookupCnpjLegalName(CNPJ)).toBe("OPEN KNOWLEDGE BRASIL");
    expect(send).toHaveBeenCalledTimes(1);

    await vi.advanceTimersByTimeAsync(1);
    expect(await lookupCnpjLegalName(CNPJ)).toBe("REDE PELO CONHECIMENTO LIVRE");
    expect(send).toHaveBeenCalledTimes(2);
  });
});
