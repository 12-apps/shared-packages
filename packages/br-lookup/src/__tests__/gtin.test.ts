import { afterEach, describe, expect, it, vi } from "vitest";

import { createGtinLookup } from "../index";

const BARCODE = "7894900010015";
const USER_AGENT = "example/1.0 (+https://example.test)";
type Config = Parameters<typeof createGtinLookup>[0];

const HIT = { code: BARCODE, product_name: " Cola LT ", brands: ["xx:brand"], quantity: "350 ml" };
const CANDIDATE = { barcode: BARCODE, name: "Cola LT", brand: "brand", quantity: "350 ml" };

/** A lookup whose two ports answer the given bodies, and the ports it was given. */
function answering({ search = { hits: [HIT] } as unknown, product = { status: 1, product: HIT } as unknown, ok = true } = {}) {
  const searchFetch = vi.fn<Config["searchFetch"]>(async () => ({ ok, json: async () => search }));
  const productFetch = vi.fn<Config["productFetch"]>(async () => ({ ok, json: async () => product }));
  const readGtin = vi.fn<Config["readGtin"]>((raw) => (raw.trim() === BARCODE ? BARCODE : null));
  return {
    searchFetch,
    productFetch,
    readGtin,
    ...createGtinLookup({ searchFetch, productFetch, userAgent: USER_AGENT, readGtin }),
  };
}

afterEach(() => {
  vi.useRealTimers();
});

describe("a search by name", () => {
  it("asks the search service through its own port, under the host's name", async () => {
    const { searchFetch, productFetch, searchGtinByName } = answering();

    expect(await searchGtinByName("Cola: LT")).toEqual([CANDIDATE]);

    expect(productFetch).not.toHaveBeenCalled();
    const url = new URL(String(searchFetch.mock.calls[0]?.[0]));
    expect(`${url.origin}${url.pathname}`).toBe("https://search.openfoodfacts.org/search");
    expect(Object.fromEntries(url.searchParams)).toEqual({
      q: 'cola lt countries:"en:brazil"',
      page_size: "8",
      fields: "code,product_name,brands,quantity",
    });
    expect(searchFetch.mock.calls[0]?.[1].headers).toEqual({ Accept: "application/json", "User-Agent": USER_AGENT });
  });

  it("drops a hit the host's reader refuses, and an empty one", async () => {
    const { searchGtinByName, readGtin } = answering({ search: { hits: [null, { code: "123", product_name: "No" }, { code: 5, product_name: "No" }, HIT] } });

    expect(await searchGtinByName("cola")).toEqual([CANDIDATE]);
    expect(readGtin).toHaveBeenCalledWith("123");
  });

  it.each([
    ["a refusal", { ok: false }],
    ["a body with no list", { search: {} }],
  ])("is empty for %s, and the miss is cached for an hour", async (_case, answer) => {
    vi.useFakeTimers();
    const { searchFetch, searchGtinByName } = answering(answer);

    expect(await searchGtinByName("cola")).toEqual([]);
    expect(await searchGtinByName("COLA")).toEqual([]);
    expect(searchFetch).toHaveBeenCalledTimes(1);

    vi.advanceTimersByTime(60 * 60 * 1_000 + 1);
    await searchGtinByName("cola");
    expect(searchFetch).toHaveBeenCalledTimes(2);
  });

  it("does not ask for less than two characters", async () => {
    const { searchFetch, searchGtinByName } = answering();

    expect(await searchGtinByName(" c ")).toEqual([]);
    expect(searchFetch).not.toHaveBeenCalled();
  });
});

describe("a description of one code", () => {
  it("asks for the code through its own port", async () => {
    const { searchFetch, productFetch, describeGtin } = answering();

    expect(await describeGtin(BARCODE)).toEqual(CANDIDATE);

    expect(searchFetch).not.toHaveBeenCalled();
    const url = new URL(String(productFetch.mock.calls[0]?.[0]));
    expect(url.hostname).toBe("world.openfoodfacts.org");
    expect(url.pathname).toBe(`/api/v2/product/${BARCODE}.json`);
    expect(url.searchParams.get("fields")).toBe("code,product_name,brands,quantity");
    expect(productFetch.mock.calls[0]?.[1].headers["User-Agent"]).toBe(USER_AGENT);
  });

  it.each([
    ["a code the database does not hold", { product: { status: 0, product: HIT } }],
    ["no product in the body", { product: { status: 1 } }],
    ["a refusal", { ok: false }],
  ])("is null for %s, and asks once", async (_case, answer) => {
    const { productFetch, describeGtin } = answering(answer);

    expect(await describeGtin(BARCODE)).toBeNull();
    expect(await describeGtin(BARCODE)).toBeNull();
    expect(productFetch).toHaveBeenCalledTimes(1);
  });

  it("asks again about a code after an hour", async () => {
    vi.useFakeTimers();
    const { productFetch, describeGtin } = answering();

    await describeGtin(BARCODE);
    vi.advanceTimersByTime(60 * 60 * 1_000 + 1);
    await describeGtin(BARCODE);

    expect(productFetch).toHaveBeenCalledTimes(2);
  });

  it("never asks about something the reader refuses", async () => {
    const { productFetch, describeGtin } = answering();

    expect(await describeGtin("hello")).toBeNull();
    expect(productFetch).not.toHaveBeenCalled();
  });
});

describe("a provider that stalls after the headers", () => {
  it("is aborted at four seconds, and the lookup answers null", async () => {
    vi.useFakeTimers();
    // The headers arrive at once; the body ends only when the request is aborted, as `fetch`'s does.
    const productFetch = vi.fn<Config["productFetch"]>(async (_url, { signal }) => ({
      ok: true,
      json: () => new Promise((_resolve, reject) => signal.addEventListener("abort", () => reject(new Error("aborted")))),
    }));
    const { describeGtin } = createGtinLookup({ searchFetch: productFetch, productFetch, userAgent: USER_AGENT, readGtin: () => BARCODE });
    const settled = vi.fn();
    void describeGtin(BARCODE).then(settled);

    await vi.advanceTimersByTimeAsync(3_999);
    expect(settled).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(1);
    expect(settled).toHaveBeenCalledWith(null);
  });
});
