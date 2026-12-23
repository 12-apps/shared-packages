import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { composeQuery, createGeocoder, hasEnoughToGeocode, precisionOf, type AddressParts } from "../index";

const parts: AddressParts = {
  addressLine: " Rua das Flores, 10 ",
  city: " Belo Horizonte ",
  state: "MG",
  postalCode: "30130-110",
};

const ROW = { lat: "-19.92", lon: "-43.94" };

/** A geocoder whose network answers `rows`, and the port it was given. */
function answering(rows: unknown, ok = true) {
  const send = vi.fn<Parameters<typeof createGeocoder>[0]["fetch"]>(async () => ({ ok, json: async () => rows }));
  return { send, geocode: createGeocoder({ fetch: send, userAgent: "example/1.0 (+https://example.test)" }) };
}

describe("the address as a query", () => {
  it.each([
    [parts, "Rua das Flores, 10, Belo Horizonte - MG, 30130-110, Brasil"],
    [{ ...parts, city: null }, "Rua das Flores, 10, MG, 30130-110, Brasil"],
    [{ ...parts, state: " ", postalCode: "" }, "Rua das Flores, 10, Belo Horizonte, Brasil"],
    [{ addressLine: null, city: null, state: null, postalCode: null }, "Brasil"],
  ])("composes %o", (address, query) => {
    expect(composeQuery(address)).toBe(query);
  });

  it.each([
    [parts, true],
    [{ ...parts, state: null, postalCode: null }, true],
    [{ ...parts, addressLine: "  " }, false],
    [{ ...parts, addressLine: null }, false],
    [{ ...parts, city: "  " }, false],
    [{ ...parts, city: null }, false],
  ])("needs a street and a city: %o is %s", (address, enough) => {
    expect(hasEnoughToGeocode(address)).toBe(enough);
  });
});

describe("precisionOf", () => {
  it.each(["house", "building", "residential_building", "apartments", "detached"])(
    "reads %s as the door, from either column",
    (kind) => {
      expect(precisionOf({ addresstype: kind })).toBe("house");
      expect(precisionOf({ addresstype: "place", type: kind })).toBe("house");
    },
  );

  it("reads a house number as the door, and a blank one or none as the street", () => {
    expect(precisionOf({ addresstype: "road", address: { house_number: "10" } })).toBe("house");
    expect(precisionOf({ addresstype: "road", address: { house_number: " " } })).toBe("street");
    expect(precisionOf({ addresstype: "road", type: "residential", address: {} })).toBe("street");
    expect(precisionOf({})).toBe("street");
  });
});

describe("createGeocoder", () => {
  it("asks Nominatim for one Brazilian match, under the host's name", async () => {
    const { send, geocode } = answering([ROW, { lat: "1", lon: "1" }]);

    expect(await geocode(parts)).toEqual({ latitude: -19.92, longitude: -43.94, precision: "street" });

    expect(send).toHaveBeenCalledTimes(1);
    const [address, init] = send.mock.calls[0]!;
    const url = new URL(address);
    expect(url.origin + url.pathname).toBe("https://nominatim.openstreetmap.org/search");
    expect(Object.fromEntries(url.searchParams)).toEqual({
      q: composeQuery(parts),
      format: "jsonv2",
      limit: "1",
      countrycodes: "br",
      addressdetails: "1",
    });
    expect(init.headers).toEqual({ "Accept-Language": "pt-BR", "User-Agent": "example/1.0 (+https://example.test)" });
  });

  it("does not ask about an address with no street or no city", async () => {
    const { send, geocode } = answering([ROW]);
    expect(await geocode({ ...parts, city: null })).toBeNull();
    expect(send).not.toHaveBeenCalled();
  });

  it("keeps no cache: the same address is asked again", async () => {
    const { send, geocode } = answering([ROW]);
    await geocode(parts);
    await geocode(parts);
    expect(send).toHaveBeenCalledTimes(2);
  });

  it.each([
    ["the poles and the date line", { lat: "-90", lon: "180" }, { latitude: -90, longitude: 180, precision: "street" }],
    ["a latitude past the pole", { lat: "90.1", lon: "0" }, null],
    ["a longitude past the date line", { lat: "0", lon: "-180.1" }, null],
    ["a latitude that is no number", { lat: "north", lon: "0" }, null],
    ["a longitude that is no number", { lat: "0", lon: "west" }, null],
    ["a row with no latitude", { lon: "0" }, null],
    ["a row with no longitude", { lat: "0" }, null],
    ["a row with a blank latitude", { lat: "", lon: "0" }, null],
    ["a row with a blank longitude", { lat: "0", lon: "" }, null],
  ])("reads %s", async (_name, row, point) => {
    expect(await answering([row]).geocode(parts)).toEqual(point);
  });

  it.each([
    ["no match", [], true],
    ["a refusal, whatever its body", [ROW], false],
    ["a body that is not a list", null, true],
  ])("answers null on %s", async (_name, rows, ok) => {
    expect(await answering(rows, ok).geocode(parts)).toBeNull();
  });
});

describe("the deadline", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  /** A network that answers only by being aborted. */
  const silent = createGeocoder({
    userAgent: "example/1.0",
    fetch: (_url, { signal }) =>
      new Promise((_resolve, reject) => {
        signal.addEventListener("abort", () => reject(new Error("aborted")));
      }),
  });

  it.each([
    ["the caller's", { timeoutMs: 1_500 }, 1_500],
    ["eight seconds when the caller names none", undefined, 8_000],
  ])("is %s, and running out of it is a miss", async (_name, options, deadline) => {
    const settled = vi.fn();
    const answer = silent(parts, options).then(settled);

    await vi.advanceTimersByTimeAsync(deadline - 1);
    expect(settled).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    await answer;
    expect(settled).toHaveBeenCalledWith(null);
  });

  it("leaves no timer behind, on an answer or a failure", async () => {
    await answering([ROW]).geocode(parts);
    const failing = createGeocoder({ userAgent: "example/1.0", fetch: () => Promise.reject(new TypeError("fetch failed")) });
    expect(await failing(parts)).toBeNull();
    expect(vi.getTimerCount()).toBe(0);
  });
});
