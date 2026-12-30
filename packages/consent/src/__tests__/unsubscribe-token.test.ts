import { describe, expect, it } from "vitest";

import { createTokenSigner } from "../token";
import { readUnsubscribeToken, signUnsubscribeToken } from "../unsubscribe-token";

const signer = () => createTokenSigner({ secret: () => "s3cret", label: "unsubscribe:v1" });
const subject = { userId: "u1", clientId: "c1", channel: "EMAIL" as const };
const signedPayload = (value: unknown) => signer().sign(Buffer.from(JSON.stringify(value)).toString("base64url"));

describe("the unsubscribe token", () => {
  it("reads back the subject it was signed for", () => {
    expect(readUnsubscribeToken(signer(), signUnsubscribeToken(signer(), subject))).toEqual(subject);
  });

  it.each(["", "abc", "abc.", ".abc", "abc.def"])("refuses the malformed %j", (token) => {
    expect(readUnsubscribeToken(signer(), token)).toBeNull();
  });

  it("refuses a third part, though the first two are genuine", () => {
    expect(readUnsubscribeToken(signer(), `${signUnsubscribeToken(signer(), subject)}.x`)).toBeNull();
  });

  it.each([[["u1", "c1", "SMS"]], [["u1", "c1"]], [["u1", "c1", "EMAIL", "x"]], [[1, "c1", "EMAIL"]], [["u1", 2, "EMAIL"]], [{ length: 3 }], ["u1"]])(
    "refuses the genuine signature of another payload, %j",
    (value) => {
      expect(readUnsubscribeToken(signer(), signedPayload(value))).toBeNull();
    },
  );

  it("refuses a signed payload that is not JSON", () => {
    expect(readUnsubscribeToken(signer(), signer().sign("bm90anNvbg"))).toBeNull();
  });
});
