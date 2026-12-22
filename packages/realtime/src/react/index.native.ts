/**
 * `@12-apps/realtime/react` on a phone (FUT-7230, ADR 0459).
 *
 * The same public names as the web entry, listed here rather than re-exported
 * from it: what differs is `./platform`, which Metro resolves to
 * `platform.native.ts`. A native host names its gateway through
 * `transport.socketUrl` (and its ticket through `transport.fetchTicket`); with
 * no `EventSource` and no `SharedWorker` in React Native the WebSocket is the
 * one wire and the host is in-page.
 */

export {
  createWebEvents,
  type EventsProviderProps,
  type UseTopicsOptions,
  type UseTopicsResult,
  type WebEvents,
  type WebEventsConfig,
} from "./create-web-events";

export {
  fallbackRefetchInterval,
  reconcileRefetchInterval,
  useRealtime,
  type UseRealtimeOptions,
  type UseRealtimeResult,
} from "./use-realtime";

export {
  RealtimeChannel,
  type OutboundFrame,
  type RealtimeChannelOptions,
} from "./connection";

export {
  createLocalHost,
  createSharedWorkerHost,
  sharedWorkerConnector,
  type ChannelHost,
  type LocalHostOptions,
  type SharedWorkerHostOptions,
  type WorkerConnector,
} from "./channel-host";

export {
  MAX_TOPICS_PER_TICKET,
  SharedRealtimeChannel,
  type SharedRealtimeChannelOptions,
} from "./shared-channel";

export {
  mergeTopics,
  sameTopics,
  SubscriptionRegistry,
  TOPIC_JOINED,
  topicServes,
  type Subscription,
  type SubscriptionHandle,
} from "./subscription-registry";

export {
  CONTROL_TOPIC,
  heartbeatProvesBroken,
  readHeartbeat,
  readServedTopics,
  SILENCE_CHECK_MS,
  SILENCE_LIMIT_MS,
  SilenceWatch,
} from "./liveness";

export {
  createWebSocketSource,
  defaultSocketUrl,
  fetchRealtimeTicket,
  mintTicketFor,
  socketUrlWithTicket,
  ticketUrlFor,
} from "./ws-source";

export type {
  RealtimeMessage,
  RealtimeStatus,
  RealtimeTransport,
  RealtimeTransportConfig,
  WireSource,
  WireSourceFactory,
} from "./types";
