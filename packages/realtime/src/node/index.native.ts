/**
 * `@12-apps/realtime/node` on a phone (FUT-7230, ADR 0459).
 *
 * The same public names as the node entry, listed here rather than re-exported
 * from it: what differs is `./socket-url` and `../react/platform`, which Metro
 * resolves to their `.native` files. Nothing here imports the React half.
 */

export { createSseSource, type SseSourceOptions } from "./sse-source";
export { SseDecoder } from "./sse-decoder";
export { createWebSocketSource, fetchRealtimeTicket, ticketUrlFor } from "../react/ws-source";
export type { RealtimeTransportConfig } from "../react/types";

export type { RealtimeMessage, RealtimeStatus } from "../react/types";

/**
 * The polling seams, which bind a node consumer exactly as they bind a tab:
 * realtime RELAXES a poll and never replaces it.
 */
export { fallbackRefetchInterval, reconcileRefetchInterval } from "../core/polling";
export { RealtimeChannel, type RealtimeChannelOptions } from "../react/connection";

export { createNodeChannel, type NodeChannelOptions } from "./channel";
export { socketUrlFor } from "./socket-url";
