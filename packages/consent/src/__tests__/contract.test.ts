import { describe, expect, it } from "vitest";

import { accountConsentBody, signupTickBody, unsubscribeOneClickBody, unsubscribePageBody, unsubscribeQuery } from "../contract";
import { consentServerManifest } from "../manifest-server";

const chars = (length: number) => "x".repeat(length);

const accepted = [
  ["the switch", accountConsentBody, { tenantSlug: chars(200), granted: false }],
  ["a sign-up tick", signupTickBody, { tenantSlug: chars(200), ticked: true }],
  ["a sign-up tick with no store", signupTickBody, { ticked: false }],
  ["a link's query", unsubscribeQuery, { token: chars(1000) }],
  ["a link's query with no token", unsubscribeQuery, {}],
  ["the page's tap", unsubscribePageBody, { token: chars(1000), clientId: chars(200) }],
  ["the page's tap with no store", unsubscribePageBody, { token: "t" }],
  ["a one-click", unsubscribeOneClickBody, { token: chars(1000) }],
] as const;

const refused = [
  ["a switch with no store", accountConsentBody, { granted: true }],
  ["a switch with an empty store", accountConsentBody, { tenantSlug: "", granted: true }],
  ["a switch with a long store", accountConsentBody, { tenantSlug: chars(201), granted: true }],
  ["a switch with no state", accountConsentBody, { tenantSlug: "s" }],
  ["a switch naming a user", accountConsentBody, { tenantSlug: "s", granted: true, userId: "u" }],
  ["a tick with an empty store", signupTickBody, { tenantSlug: "", ticked: true }],
  ["a tick with a long store", signupTickBody, { tenantSlug: chars(201), ticked: true }],
  ["a tick with no state", signupTickBody, { tenantSlug: "s" }],
  ["a tick naming a user", signupTickBody, { ticked: true, userId: "u" }],
  ["a long token in the query", unsubscribeQuery, { token: chars(1001) }],
  ["an unknown field in the query", unsubscribeQuery, { token: "t", userId: "u" }],
  ["a tap with an empty token", unsubscribePageBody, { token: "" }],
  ["a tap with a long token", unsubscribePageBody, { token: chars(1001) }],
  ["a tap with a long store", unsubscribePageBody, { token: "t", clientId: chars(201) }],
  ["a tap naming a user", unsubscribePageBody, { token: "t", userId: "u" }],
  ["a one-click with an empty token", unsubscribeOneClickBody, { token: "" }],
  ["a one-click with a long token", unsubscribeOneClickBody, { token: chars(1001) }],
  ["a one-click naming a store", unsubscribeOneClickBody, { token: "t", clientId: "c" }],
] as const;

describe("what the routes accept", () => {
  it.each(accepted)("%s", (_case, schema, body) => {
    expect(schema.parse(body)).toEqual(body);
  });

  it.each(refused)("refuses %s", (_case, schema, body) => {
    expect(schema.safeParse(body).success).toBe(false);
  });
});

it("the server manifest carries the package's name", () => {
  expect(consentServerManifest.name).toBe("@12-apps/consent");
});
