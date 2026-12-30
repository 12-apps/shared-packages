import { describe, expect, it, vi } from "vitest";

import { applySignupTick, SIGNUP_MARKETING_COOKIE, SIGNUP_MARKETING_TTL_MS, signSignupTick, type SignupTickPorts } from "../signup-tick";
import { createTokenSigner } from "../token";

const signer = createTokenSigner({ secret: () => "s3cret", label: "signup:v1" });
const NOW = new Date("2026-12-01T12:00:00.000Z");
const fresh = signSignupTick(signer, "c1", NOW.getTime());

function press(value: string | undefined, over: Partial<SignupTickPorts> = {}) {
  const jar = { get: vi.fn(() => (value === undefined ? undefined : { value })), delete: vi.fn() };
  const ports = {
    signer,
    cookies: async () => jar,
    gateOn: vi.fn(async () => true),
    grant: vi.fn(async () => true),
    onFailure: vi.fn(),
    ...over,
  };
  return { jar, ports };
}

describe("applySignupTick", () => {
  it("grants the store the cookie names to the new account, once, and drops the cookie", async () => {
    const { jar, ports } = press(fresh);
    await applySignupTick(ports, "u1", NOW);
    expect(jar.get).toHaveBeenCalledWith(SIGNUP_MARKETING_COOKIE);
    expect(jar.delete).toHaveBeenCalledWith(SIGNUP_MARKETING_COOKIE);
    expect(ports.grant).toHaveBeenCalledTimes(1);
    expect(ports.grant).toHaveBeenCalledWith({ userId: "u1", clientId: "c1", source: "SIGNUP", now: NOW });
    expect(ports.onFailure).not.toHaveBeenCalled();
  });

  it.each([
    ["absent", undefined],
    ["short of a part", "c1.1"],
    ["tampered", fresh.replace("c1", "c2")],
    ["expired at this instant", signSignupTick(signer, "c1", NOW.getTime() - SIGNUP_MARKETING_TTL_MS)],
  ])("grants nothing and leaves the jar alone when the cookie is %s", async (_case, value) => {
    const { jar, ports } = press(value);
    await applySignupTick(ports, "u1", NOW);
    expect(ports.grant).not.toHaveBeenCalled();
    expect(jar.delete).not.toHaveBeenCalled();
    expect(ports.onFailure).not.toHaveBeenCalled();
  });

  it("drops the cookie but grants nothing with no account, or at a store whose gate is off", async () => {
    const nobody = press(fresh);
    await applySignupTick(nobody.ports, null, NOW);
    const off = press(fresh, { gateOn: async () => false });
    await applySignupTick(off.ports, "u1", NOW);
    for (const { jar, ports } of [nobody, off]) {
      expect(jar.delete).toHaveBeenCalledTimes(1);
      expect(ports.grant).not.toHaveBeenCalled();
    }
  });

  it("still grants where cookies cannot be changed", async () => {
    const { jar, ports } = press(fresh);
    jar.delete.mockImplementation(() => {
      throw new Error("read-only");
    });
    await applySignupTick(ports, "u1", NOW);
    expect(ports.grant).toHaveBeenCalledTimes(1);
    expect(ports.onFailure).not.toHaveBeenCalled();
  });

  it("reports a failed grant and never fails the sign-up", async () => {
    const boom = new Error("db down");
    const { ports } = press(fresh, { grant: async () => Promise.reject(boom) });
    await expect(applySignupTick(ports, "u1", NOW)).resolves.toBeUndefined();
    expect(ports.onFailure).toHaveBeenCalledWith(boom);
  });
});
