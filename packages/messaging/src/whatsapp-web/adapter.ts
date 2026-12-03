import { ChannelMediaFailure, ChannelSendFailure, OPEN_SEND_POLICY, type ChannelAdapter, type SendPolicy } from "../core/channel";
import { WHATSAPP_CHANNEL } from "../whatsapp";
import { parseEnvelope } from "./envelope";
import type { WhatsAppWebSession } from "./session";

export interface WhatsAppWebAdapterConfig {
  /**
   * The session that serves an account: one session, or a lookup by the
   * connection's account id (the linked number's digits). A session serves
   * only the account it is linked to.
   */
  sessions: WhatsAppWebSession | ((accountId: string) => WhatsAppWebSession | undefined);
  /**
   * The channel key. Default `whatsapp`, the Cloud adapter's: a host switches a
   * number between the two transports by mounting one adapter or the other,
   * and its connections and conversations stay where they are. Give another
   * key (`whatsapp-web`) to run both side by side.
   */
  kind?: string;
  /**
   * When free-form sends are allowed. Default: always. A personal account has
   * no service window; that window is a rule of the Business API.
   */
  policy?: SendPolicy;
}

/**
 * The WhatsApp Web adapter: the same `ChannelAdapter` as the Cloud one, over
 * a Baileys session instead of the Graph API.
 *
 * - `handshake` and `verify`: there is no webhook. The verify FAILS CLOSED,
 *   so the webhook route refuses any POST to this channel: inbound arrives
 *   only from the session's own socket, through `engine.receive`.
 * - `parse` reads the session's envelope (normalized events, never Baileys'
 *   raw objects).
 * - `send` and `fetchMedia` go through the session. The connection's
 *   credential is not used: the linked device's keys live in the session's
 *   auth store.
 */
export function createWhatsAppWebAdapter(config: WhatsAppWebAdapterConfig): ChannelAdapter {
  const sessionFor = (accountId: string): WhatsAppWebSession | undefined => {
    if (typeof config.sessions === "function") return config.sessions(accountId);
    return config.sessions.accountId() === accountId ? config.sessions : undefined;
  };
  return {
    kind: config.kind ?? WHATSAPP_CHANNEL,
    handshake: () => null,
    verify: () => false,
    parse: parseEnvelope,
    send: async ({ accountId, to, content }) => {
      const session = sessionFor(accountId);
      if (!session) throw new ChannelSendFailure("NOT_CONNECTED", "no open WhatsApp Web session for this account");
      return session.send(to, content);
    },
    fetchMedia: async ({ accountId, mediaId, maxBytes, timeoutMs }) => {
      const session = sessionFor(accountId);
      if (!session) throw new ChannelMediaFailure("NOT_CONNECTED", "no open WhatsApp Web session for this account");
      return session.downloadMedia(mediaId, { maxBytes, ...(timeoutMs !== undefined ? { timeoutMs } : {}) });
    },
    policy: config.policy ?? OPEN_SEND_POLICY,
  };
}
