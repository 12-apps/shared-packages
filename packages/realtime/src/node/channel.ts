import { RealtimeChannel, type RealtimeChannelOptions } from "../react/connection";
import type { RealtimeTransportConfig } from "../react/types";
import { createWebSocketSource } from "../react/ws-source";

import { socketUrlFor } from "./socket-url";
import { createSseSource, type SseSourceOptions } from "./sse-source";

/** A node channel: {@link RealtimeChannelOptions} minus the seam we fill. */
export interface NodeChannelOptions extends Omit<RealtimeChannelOptions, "createSource"> {
  /** How the stream is opened — the credential seam. See {@link SseSourceOptions}. */
  sse?: SseSourceOptions;
}

/**
 * Open one subscription, socket first, with the browser client's own recovery.
 *
 * Connects on construction and reconnects for ever until `close()`, exactly as
 * it does in a tab — and over the same wires, in the same order: the gateway's
 * WebSocket when one can be opened, {@link createSseSource} when it cannot.
 * That order is not a preference. The socket is the only wire with a
 * client→server half, so `subscribe`, `unsubscribe` and `ping` exist only on
 * it, and its reconnect costs one frame where the stream costs a request.
 *
 * **The ticket round trip is authenticated and the stream is authenticated, and
 * they are separate requests.** A consumer that passes credentials to `sse` and
 * not to `transport.fetchTicket` gets a 401 on the ticket, no socket, and a
 * working stream — i.e. it lands back on the demotion without being told. Pass
 * the same fetch to both.
 */
export function createNodeChannel(options: NodeChannelOptions): RealtimeChannel {
  const { sse, transport, ...channel } = options;
  const derived = socketUrlFor(options.url);
  const resolved: RealtimeTransportConfig = {
    ...(derived ? { socketUrl: derived } : {}),
    ...transport,
  };
  return new RealtimeChannel({
    ...channel,
    transport: resolved,
    createSource: (url, wire) => {
      if (wire === "ws") {
        const socket = createWebSocketSource(url, resolved);
        if (socket) return socket;
      }
      // An empty URL is a host that named no endpoint: nothing to open.
      return url ? createSseSource(url, sse) : null;
    },
  });
}
