/**
 * The `@12-apps/postal-code` adoption (FUT-7333), through the wiring consumer
 * like every other surface here: the lookup by postal code and the search by
 * street, mounted at `/api`, so they answer at `/api/postal-code/:postalCode`
 * and `/api/postal-code-search`.
 *
 * What is the HOST's, and all that is here:
 *  - the fetch port. A harness never reaches the network, so it is a recorded
 *    one: BrasilAPI knows one code and ViaCEP one street in one town; every
 *    other call answers 404, which the package reads as not found (a code) or
 *    as a failure (a search);
 *  - the budget (`allowed`): the harness never meters, so every call may ask;
 *  - the fallback town: none, so a search with no typed town asks nothing.
 */
import { postalCodeManifest } from "@12-apps/postal-code/manifest";
import { postalCodeServerManifest } from "@12-apps/postal-code/manifest/server";
import type { MountedRoute } from "@12-apps/wiring";
import { createWiringHost, type WiringReport } from "@12-apps/wiring/consumer";
import type { Hono } from "hono";

import { harnessLoggerFor, honoRouterFor } from "./wire-hono";

/** Where `mount-surfaces.ts` hangs the router — the adoption's claim. */
export const POSTAL_CODE_MOUNT_PATH = "/api";

/** The one code the recorded BrasilAPI knows. */
export const HARNESS_POSTAL_CODE = "01310100";

const RECORDED: Readonly<Record<string, unknown>> = {
  [`https://brasilapi.com.br/api/cep/v2/${HARNESS_POSTAL_CODE}`]: {
    cep: HARNESS_POSTAL_CODE,
    state: "SP",
    city: "São Paulo",
    neighborhood: "Bela Vista",
    street: "Avenida Paulista",
  },
  "https://viacep.com.br/ws/SP/Guarulhos/Dom%20Pedro/json/": [
    {
      cep: "07010000",
      logradouro: "Rua Dom Pedro II",
      complemento: "",
      bairro: "Centro",
      localidade: "Guarulhos",
      uf: "SP",
    },
  ],
};

/** The recorded fetch port: a known URL answers its body, any other 404. */
function recordedFetch(
  url: string,
): Promise<{ ok: boolean; status: number; json(): Promise<unknown> }> {
  const body = RECORDED[url];
  if (body === undefined)
    return Promise.resolve({
      ok: false,
      status: 404,
      json: () => Promise.resolve({}),
    });
  return Promise.resolve({
    ok: true,
    status: 200,
    json: () => Promise.resolve(body),
  });
}

/** The caller every postal-code route sees: the routes ask for one, and read nothing of it. */
const CALLER = { id: "harness-postal-code" } as const;

export function wirePostalCode(): {
  router: Hono;
  report: WiringReport;
  routes: readonly MountedRoute[];
} {
  const host = createWiringHost({
    name: "harness-backend",
    kind: "server",
    ports: { loggerFor: harnessLoggerFor },
  });
  host.adoptServer({
    manifest: postalCodeManifest,
    server: postalCodeServerManifest,
    bindings: {
      http: {
        mountPath: POSTAL_CODE_MOUNT_PATH,
        config: {
          fetch: recordedFetch,
          userAgent: "BackendHarness/0.0.0",
          country: "BR",
          allowed: () => true,
          fallbackTown: () => null,
        },
      },
    },
  });
  const wired = host.assemble();
  return {
    router: honoRouterFor(wired.routes, () => CALLER),
    report: wired.report,
    routes: wired.routes,
  };
}
