import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import * as web from "../index";
import * as native from "../index.native";
import * as webPlatform from "../platform";
import * as nativePlatform from "../platform.native";
import { TOPIC_JOINED } from "../subscription-registry";
import type { RealtimeMessage, RealtimeStatus } from "../types";

/**
 * The native entry on a runtime with no page (FUT-7230): node has no `window`,
 * `document` or `location`, and `./platform` is redirected to the file Metro
 * would pick.
 */
vi.mock("../platform", () => import("../platform.native"));

/** `./platform.native` answers every question the web file does, with the same types. */
const PARITY: typeof webPlatform = nativePlatform;

const SOCKET_URL = "wss://api.example.test/ws";

/** A `WebSocket` the host hands in through `transport.webSocket`. */
function fakeSockets() {
  const opened: FakeSocket[] = [];
  class FakeSocket {
    readyState = 1;
    onopen: ((event: unknown) => void) | null = null;
    onmessage: ((event: { data: unknown }) => void) | null = null;
    onerror: ((event: unknown) => void) | null = null;
    onclose: ((event: unknown) => void) | null = null;
    readonly sent: string[] = [];
    constructor(readonly url: string) {
      opened.push(this);
    }
    send(payload: string): void {
      this.sent.push(payload);
    }
    close(): void {}
    say(topic: string, type: string, data: Record<string, unknown> = {}): void {
      this.onmessage?.({ data: JSON.stringify({ topic, type, data, ts: 1, id: `${topic}-${type}` }) });
    }
  }
  const transport = { socketUrl: SOCKET_URL, webSocket: FakeSocket as unknown as typeof WebSocket, fetchTicket: () => Promise.resolve("t1") };
  return { opened, transport, latest: () => opened[opened.length - 1]! };
}

const settle = () => vi.advanceTimersByTimeAsync(0);

function watched(transport?: native.RealtimeTransportConfig) {
  const onStatusChange = vi.fn<(status: RealtimeStatus) => void>();
  const onMessage = vi.fn<(message: RealtimeMessage) => void>();
  const channel = new native.RealtimeChannel({
    url: "/account/realtime?topics=a",
    transport,
    random: () => 0,
    onStatusChange,
    onMessage,
  });
  const statuses = () => onStatusChange.mock.calls.map(([status]) => status);
  return { channel, statuses, onMessage };
}

describe("@12-apps/realtime/react under react-native", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("publishes the same names as the web entry", () => {
    expect(Object.keys(native).sort()).toEqual(Object.keys(web).sort());
    expect(Object.keys(PARITY).sort()).toEqual(Object.keys(webPlatform).sort());
  });

  it("opens nothing and throws nothing when the host names no endpoint", async () => {
    expect([typeof window, typeof document, typeof location]).toEqual(["undefined", "undefined", "undefined"]);
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);

    expect(native.createWebSocketSource("/account/realtime")).toBeNull();
    const unnamed = watched();
    await vi.advanceTimersByTimeAsync(60_000);

    const seen = [unnamed.channel.status, unnamed.statuses(), fetch.mock.calls.length];
    expect(seen).toEqual(["unavailable", ["connecting", "unavailable"], 0]);
    unnamed.channel.close();
  });

  it("connects to the named socket, reports the drop, reconnects and keeps delivering", async () => {
    const sockets = fakeSockets();
    const run = watched(sockets.transport);
    await settle();
    expect(sockets.latest().url).toBe(`${SOCKET_URL}?ticket=t1`);
    sockets.latest().onopen?.({});

    sockets.latest().onclose?.({});
    await vi.advanceTimersByTimeAsync(1_000);
    sockets.latest().onopen?.({});
    sockets.latest().say("a", "changed", { n: 2 });

    expect(run.statuses()).toEqual(["connecting", "connected", "disconnected", "connecting", "connected"]);
    expect(run.onMessage.mock.calls.map(([event]) => event.data)).toEqual([{ n: 2 }]);
    run.channel.close();
  });

  it("keeps trying a socket that never opened, with no SSE to demote to", async () => {
    const sockets = fakeSockets();
    const run = watched(sockets.transport);
    await settle();

    sockets.latest().onclose?.({});
    await vi.advanceTimersByTimeAsync(1_000);
    sockets.latest().onopen?.({});

    expect([sockets.opened.length, run.channel.wire, run.channel.status]).toEqual([2, "ws", "connected"]);
    run.channel.close();
  });

  it("gives up on a socket that never opens after the same attempts the web stream gets", async () => {
    const sockets = fakeSockets();
    const run = watched(sockets.transport);

    for (let attempt = 0; attempt < 6; attempt += 1) {
      await vi.advanceTimersByTimeAsync(10_000);
      sockets.latest().onclose?.({});
    }

    expect([sockets.opened.length, run.channel.status]).toEqual([4, "unavailable"]);
    run.channel.close();
  });

  it("replaces a socket that went silent, as one suspended in the background does", async () => {
    const sockets = fakeSockets();
    const run = watched(sockets.transport);
    await settle();
    sockets.latest().onopen?.({});

    await vi.advanceTimersByTimeAsync(native.SILENCE_LIMIT_MS + native.SILENCE_CHECK_MS + 1_000);

    expect(sockets.opened.length).toBe(2);
    run.channel.close();
  });

  it("runs in the page with no SharedWorker, and announces the topics again after a gap", async () => {
    const sockets = fakeSockets();
    const onMessage = vi.fn<(message: RealtimeMessage) => void>();
    const host = native.createLocalHost(
      "/account/realtime",
      { onMessage, onStatusChange: () => {} },
      { transport: sockets.transport, random: () => 0 },
    );
    const connector = native.sharedWorkerConnector(() => {
      throw new Error("never spawned");
    });
    expect([connector(), host.kind]).toEqual([null, "in-page"]);

    host.setTopics(["a"]);
    const open = async (): Promise<void> => {
      await settle();
      sockets.latest().onopen?.({});
      sockets.latest().say(native.CONTROL_TOPIC, "subscribed", { topics: ["a"] });
    };
    await open();
    sockets.latest().onclose?.({});
    await vi.advanceTimersByTimeAsync(1_000);
    await open();

    const joined = onMessage.mock.calls.filter(([event]) => event.type === TOPIC_JOINED);
    expect(joined.map(([event]) => event.topic)).toEqual(["a", "a"]);
    host.close();
  });

  it("closes a worker port where `window` exists without event listeners, as in React Native", () => {
    vi.stubGlobal("window", {});
    const postMessage = vi.fn();
    const port = { postMessage, start: () => {}, close: () => {}, onmessage: null };
    const host = native.createSharedWorkerHost(
      "/account/realtime",
      { onMessage: () => {}, onStatusChange: () => {} },
      () => port as unknown as MessagePort,
      { fallback: () => ({ kind: "in-page", setTopics: () => {}, close: () => {} }) },
    );

    host?.close();

    expect(postMessage.mock.calls).toEqual([[{ type: "bye" }]]);
  });
});
