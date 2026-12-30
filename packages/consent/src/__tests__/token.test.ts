import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";

import { createTokenSigner } from "../token";

const mac = (text: string) => createHmac("sha256", "s3cret").update(text).digest("base64url");
const labelled = () => createTokenSigner({ secret: () => "s3cret", label: "kind:v1" });

describe("createTokenSigner", () => {
  it("signs over the label and the payload", () => {
    expect(labelled().sign("a.1")).toBe(`a.1.${mac("kind:v1:a.1")}`);
  });

  it("signs over the payload alone when the label is null", () => {
    expect(createTokenSigner({ secret: () => "s3cret", label: null }).sign("a.1")).toBe(`a.1.${mac("a.1")}`);
  });

  it("knows its own signature, and refuses another label's, a changed payload and a wrong length", () => {
    const own = mac("kind:v1:a.1");
    expect(labelled().genuine("a.1", own)).toBe(true);
    expect(labelled().genuine("a.2", own)).toBe(false);
    expect(labelled().genuine("a.1", mac("other:v1:a.1"))).toBe(false);
    expect(labelled().genuine("a.1", own.slice(1))).toBe(false);
  });

  it("asks for the secret at every signature, and lets a missing one throw", () => {
    let secret = "one";
    const rotating = createTokenSigner({ secret: () => secret, label: null });
    const before = rotating.sign("a");
    secret = "two";
    expect(rotating.sign("a")).not.toBe(before);
    const none = createTokenSigner({
      secret: () => {
        throw new Error("no secret");
      },
      label: null,
    });
    expect(() => none.sign("a")).toThrow("no secret");
    expect(() => none.genuine("a", "b")).toThrow("no secret");
  });
});
