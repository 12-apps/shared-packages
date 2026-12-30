import { describe, expect, it } from "vitest";

import { signSignupTick } from "../signup-tick";
import { createTokenSigner } from "../token";
import { readUnsubscribeToken, signUnsubscribeToken } from "../unsubscribe-token";

/**
 * The tokens as literals. They already sit in mailboxes and in browsers, so a
 * change to the bytes that are signed breaks links a buyer may still use, and a
 * test that computes its expectation would follow that change. The secret is
 * made up. A host pins its own labels the same way.
 */
const secret = () => "pin-marketing-secret-not-real";
const unsubscribe = createTokenSigner({ secret, label: "host:marketing-unsubscribe:v1" });
const signup = createTokenSigner({ secret, label: "host:marketing-signup:v1" });
const subject = { userId: "user-1", clientId: "store-1", channel: "EMAIL" as const };
const UNSUBSCRIBE = "WyJ1c2VyLTEiLCJzdG9yZS0xIiwiRU1BSUwiXQ.qBMjix3kyDoLlm-A05qGQBh7_EBo_S282QBjoK8g3c0";

describe("the signed bytes, pinned", () => {
  it("signs the unsubscribe token", () => {
    expect(signUnsubscribeToken(unsubscribe, subject)).toBe(UNSUBSCRIBE);
  });

  it("reads a token already in a mailbox", () => {
    expect(readUnsubscribeToken(unsubscribe, UNSUBSCRIBE)).toEqual(subject);
  });

  it("signs the sign-up tick, ten minutes ahead", () => {
    expect(signSignupTick(signup, "store-1", 1_768_478_400_000)).toBe("store-1.1768479000000.2m_u7F4G2emdfi8_A1tEvQC2II_VO-CZZe7WkdH3l7o");
  });
});
