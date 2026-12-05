/**
 * The wiring-compliance suite: the manifest is a plain `satisfies`-checked
 * value with the contract as a type-only devDependency, so the producer
 * assertions run HERE — and a real wiring host adopts the package, which is
 * the whole claim: any host mounts `/health` and `/version` by declaring it.
 */
import { describe, expect, it } from "vitest";
import { createWiringHost } from "@12-apps/wiring/consumer";
import { assertExportsMirror, defineManifest, defineServerManifest } from "@12-apps/wiring/producer";

import packageJson from "../../../package.json";
import { createApiHealth } from "../../index";
import { healthManifest } from "../index";
import { healthServerManifest } from "../server";

describe("the health manifest", () => {
  it("passes the producer assertions", () => {
    expect(defineManifest(healthManifest)).toBe(healthManifest);
    expect(defineServerManifest(healthManifest, healthServerManifest)).toBe(healthServerManifest);
  });

  it("inventories http alone, its factory being createApiHealth itself", () => {
    expect(healthManifest.server).toEqual(["http"]);
    expect(healthServerManifest.http.create).toBe(createApiHealth);
    expect(healthManifest.observability).toEqual({ namespace: "health" });
  });

  it("exports a subpath for every runtime it inventories, and none it does not", () => {
    expect(() => assertExportsMirror(healthManifest, packageJson)).not.toThrow();
  });
});

describe("a host adopting it", () => {
  it("mounts GET /api/health and GET /api/version as public routes", async () => {
    const host = createWiringHost({
      name: "api",
      kind: "server",
      ports: { loggerFor: () => ({ info: () => {}, warn: () => {}, error: () => {} }) },
    });
    host.adoptServer({
      manifest: healthManifest,
      server: healthServerManifest,
      bindings: {
        http: {
          mountPath: "/api",
          config: { version: { name: "web", version: "1.4.0" }, checks: { db: () => true }, timeoutMs: 1000 },
        },
      },
    });
    const { routes } = host.assemble();
    expect(routes.map((m) => `${m.route.method} ${m.mountPath}${m.route.path} ${m.route.kind}`).sort()).toEqual([
      "GET /api/health public",
      "GET /api/version public",
    ]);
    const health = routes.find((m) => m.route.path === "/health")!;
    expect(await health.route.handle({ actor: undefined as never, params: {}, query: {} })).toMatchObject({
      status: 200,
      body: { status: "ok", checks: { db: { status: "ok" } } },
    });
  });
});
