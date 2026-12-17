/**
 * `@12-apps/postal-code` from its packed tarball, mounted by this host at
 * `/api` (FUT-7333): the lookup by code and the search by street answer
 * through the real Hono app, over the host's recorded fetch port.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { createHarnessBackend, type HarnessBackend } from "../src/app";
import { HARNESS_POSTAL_CODE } from "../src/postal-code-host";

let backend: HarnessBackend;

beforeAll(async () => {
  backend = await createHarnessBackend();
}, 120_000);

afterAll(async () => {
  await backend.close();
});

describe("the postal-code package, mounted at /api", () => {
  it("answers a known code with its address", async () => {
    const response = await backend.app.request(
      `/api/postal-code/${HARNESS_POSTAL_CODE}`,
    );
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      data: {
        status: "found",
        address: {
          postalCode: HARNESS_POSTAL_CODE,
          city: "São Paulo",
          state: "SP",
        },
      },
    });
  });

  it("answers an unknown code as not found", async () => {
    const response = await backend.app.request("/api/postal-code/99999999");
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ data: { status: "notFound" } });
  });

  it("searches a street in a typed town and answers its codes", async () => {
    const response = await backend.app.request(
      "/api/postal-code-search?street=Dom%20Pedro&city=Guarulhos&state=SP",
    );
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      data: {
        status: "found",
        city: "Guarulhos",
        state: "SP",
        candidates: [{ postalCode: "07010000" }],
      },
    });
  });

  it("refuses a search query with an unknown key with 422", async () => {
    const response = await backend.app.request(
      "/api/postal-code-search?street=Dom%20Pedro&town=Guarulhos",
    );
    expect(response.status).toBe(422);
  });
});
