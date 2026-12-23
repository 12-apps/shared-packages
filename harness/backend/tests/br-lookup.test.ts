/**
 * `@12-apps/br-lookup` from its packed tarball, used once by a consumer: the
 * three lookups answer over recorded providers, so nothing leaves the machine.
 * The package's own suite holds the rules; this holds that the published entry
 * loads with its two dependencies and answers.
 */
import { describe, expect, it } from "vitest";

import { createCnpjLookup, createGeocoder, createGtinLookup } from "@12-apps/br-lookup";

const USER_AGENT = "BackendHarness/0.0.0";
const CNPJ = "11222333000181";
const BARCODE = "7894900010015";
const HIT = { code: BARCODE, product_name: "Cola", brands: "brand", quantity: "350 ml" };

/** What each recorded provider answers, by host. */
const RECORDED: Readonly<Record<string, unknown>> = {
  "nominatim.openstreetmap.org": [{ lat: "-23.56", lon: "-46.65", addresstype: "building" }],
  "brasilapi.com.br": { cnpj: CNPJ, razao_social: "EMPRESA EXEMPLO", ddd_telefone_1: "1133334444" },
  "search.openfoodfacts.org": { hits: [HIT] },
  "world.openfoodfacts.org": { status: 1, product: HIT },
};

/** The recorded fetch port: a known host answers its body, any other is refused. */
function recordedFetch(url: string): Promise<{ ok: boolean; json(): Promise<unknown> }> {
  const body = RECORDED[new URL(url).hostname];
  return Promise.resolve({ ok: body !== undefined, json: () => Promise.resolve(body) });
}

describe("the br-lookup package, from its tarball", () => {
  it("places an address", async () => {
    const geocode = createGeocoder({ fetch: recordedFetch, userAgent: USER_AGENT });

    await expect(
      geocode({ addressLine: "Avenida Paulista, 1000", city: "São Paulo", state: "SP", postalCode: null }),
    ).resolves.toEqual({ latitude: -23.56, longitude: -46.65, precision: "house" });
  });

  it("resolves a CNPJ to its company", async () => {
    const { lookupCnpj } = createCnpjLookup({
      fetch: recordedFetch,
      userAgent: USER_AGENT,
      respell: () => Promise.resolve(null),
    });

    await expect(lookupCnpj("11.222.333/0001-81")).resolves.toMatchObject({
      taxId: CNPJ,
      legalName: "EMPRESA EXEMPLO",
      phone: "(11) 3333-4444",
    });
  });

  it("finds a product's barcode by name and by code", async () => {
    const { searchGtinByName, describeGtin } = createGtinLookup({
      searchFetch: recordedFetch,
      productFetch: recordedFetch,
      userAgent: USER_AGENT,
      readGtin: (raw) => (raw === BARCODE ? raw : null),
    });
    const candidate = { barcode: BARCODE, name: "Cola", brand: "brand", quantity: "350 ml" };

    await expect(searchGtinByName("cola")).resolves.toEqual([candidate]);
    await expect(describeGtin(BARCODE)).resolves.toEqual(candidate);
  });
});
