import { afterEach, describe, expect, it, vi } from "vitest";

import * as node from "../index";
import * as native from "../index.native";
import * as webSocketUrl from "../socket-url";
import * as nativeSocketUrl from "../socket-url.native";

/** The native node entry (FUT-7230), with the two files Metro would pick. */
vi.mock("../socket-url", () => import("../socket-url.native"));
vi.mock("../../react/platform", () => import("../../react/platform.native"));

const PARITY: typeof webSocketUrl = nativeSocketUrl;

describe("@12-apps/realtime/node under react-native", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("publishes the same names as the node entry", () => {
    expect(Object.keys(native).sort()).toEqual(Object.keys(node).sort());
    expect(Object.keys(PARITY)).toEqual(Object.keys(webSocketUrl));
  });

  it.each([
    "http://api.test/sub",
    "https://API.test:443/sub?topics=a",
    "https://user:secret@api.test:8443/sub",
    "http://127.0.0.1:80",
    "http://[::1]:3000/sub",
  ])("derives the gateway of %s as the URL class does", async (url) => {
    const actual = await vi.importActual<typeof webSocketUrl>("../socket-url");

    expect(native.socketUrlFor(url)).toBe(actual.socketUrlFor(url));
  });

  it.each(["", "/account/realtime", "not a url"])("names no gateway for %j", (url) => {
    expect(native.socketUrlFor(url)).toBe("");
  });

  it("opens nothing and throws nothing when the host names no endpoint", () => {
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);

    const channel = native.createNodeChannel({ url: "" });

    expect([channel.status, fetch.mock.calls.length]).toEqual(["unavailable", 0]);
    channel.close();
  });
});
