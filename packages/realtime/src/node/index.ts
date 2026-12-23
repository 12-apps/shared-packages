/**
 * `@12-apps/realtime/node` — subscribing from a runtime that is not a browser.
 *
 * A desktop agent, a worker, a CLI that watches a store: each wants the exact
 * behaviour the browser client already has, and none of them has `EventSource`.
 * So this entry point is deliberately thin — an event-stream
 * {@link createSseSource} plus a factory that plugs it into the SAME
 * `RealtimeChannel` the browser drives.
 *
 * **The socket is the primary wire here, exactly as it is in a tab.** An
 * earlier version of this file said "`transport` is accepted and ignored: there
 * is no socket here", and that was wrong in a way that is invisible from
 * outside: the channel reported `connected`, so a consumer looked live while
 * running on the demotion. The package's own `createWebSocketSource` is
 * runtime-agnostic — its two browser dependencies, the ticket `fetch` and the
 * endpoint `location`, are both seams — so the node factory below is the same
 * ws-then-sse shape the browser's default factory has, with
 * {@link createSseSource} where a tab would put `EventSource`.
 *
 * Nothing about the CONTRACT changes with the runtime, and the two that bite
 * hardest are worth restating where a new consumer will read them:
 *
 *   - **Keep your poll.** An event is a hint to re-read, never the data, and
 *     delivery is best-effort. A consumer that stopped polling because the
 *     channel says `connected` has replaced a slow answer with a wrong one.
 *   - **Events carry identifiers.** Re-read through the endpoint that already
 *     decides what this subject may see; the envelope decides nothing.
 *
 * The React half (`../react`) is not importable here — it pulls React in — and
 * does not need to be: everything this file touches is framework-free.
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
