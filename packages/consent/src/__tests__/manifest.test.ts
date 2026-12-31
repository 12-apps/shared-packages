import { describe, expect, it } from "vitest";
import { assertExportsMirror, defineManifest } from "@12-apps/wiring/producer";

import packageJson from "../../package.json";
import { consentManifest } from "../manifest";
import { consentServerManifest } from "../manifest-server";
import type { ConsentApiConfig } from "../server";

describe("@12-apps/consent wiring manifest", () => {
  it("satisfies the producer's own validation and exports every subpath a host resolves", () => {
    expect(() => defineManifest(consentManifest)).not.toThrow();
    expect(() => assertExportsMirror(consentManifest, packageJson)).not.toThrow();
  });

  it("carries the http capability alone, and declares the db it owns: the partial and its migrations", () => {
    expect(consentManifest.server).toEqual(["http"]);
    expect(Object.keys(consentServerManifest)).toContain("http");
    expect(consentManifest.db).toEqual({ partial: "prisma/consent.prisma", migrations: "prisma/migrations" });
  });

  it("builds the five buyer routes, the three with no session marked public", () => {
    const { routes } = consentServerManifest.http.create({} as unknown as ConsentApiConfig);
    expect(routes.map((route) => `${route.method} ${route.path} ${route.kind ?? "guarded"}`)).toEqual([
      "GET /marketing-consents guarded",
      "PUT /marketing-consents guarded",
      "PUT /marketing-consents/signup public",
      "GET /marketing-unsubscribe public",
      "POST /marketing-unsubscribe public",
    ]);
  });
});
