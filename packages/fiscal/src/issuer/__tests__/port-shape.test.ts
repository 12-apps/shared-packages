import { describe, expectTypeOf, it } from "vitest";

import type { Issuer } from "../port";

/**
 * A host reads a call's argument off the port by key, as
 * `Parameters<NonNullable<Issuer[K]>>[0]` (a log wrapper, a decorator). That
 * only compiles while every member of `Issuer` is a method, optional or not;
 * a member that is an object would break every such host on a minor release.
 * The check is the type-check of this file (`check-types`), not the run.
 */
type Call<K extends keyof Issuer> = Parameters<NonNullable<Issuer[K]>>[0];
type Members = { [K in keyof Issuer]-?: NonNullable<Issuer[K]> }[keyof Issuer];

describe("the Issuer port's shape", () => {
  it("has only methods, so a host can take any call's argument by key", () => {
    expectTypeOf<Members>().toExtend<(...args: never[]) => unknown>();
    expectTypeOf<Call<"issue">>().toHaveProperty("document");
    expectTypeOf<Call<"lookup">>().toHaveProperty("accessKey");
  });
});
