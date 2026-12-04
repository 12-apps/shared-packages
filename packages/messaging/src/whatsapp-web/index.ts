/**
 * `@12-apps/messaging/whatsapp-web` — WhatsApp over the WhatsApp Web protocol
 * (a linked device, through Baileys), as an alternative transport to the
 * official Cloud API adapter at `@12-apps/messaging/whatsapp`.
 *
 * UNOFFICIAL. WhatsApp's terms forbid unofficial clients and the number used
 * may be banned. A linked session's keys give full access to the account:
 * where they live is the host's decision (`AuthStateStore`), and the package
 * never logs them. See the README's "WhatsApp Web (unofficial)" section.
 *
 * Baileys is NOT a dependency: the host installs `baileys` and passes the
 * module in. Nothing here loads it.
 */
export { createWhatsAppWebAdapter, type WhatsAppWebAdapterConfig } from "./adapter";
export {
  createWhatsAppWebSession,
  renderOutboundText,
  type WhatsAppWebSession,
  type WhatsAppWebSessionConfig,
  type WhatsAppWebStatus,
} from "./session";
export { clearAuthState, createMemoryAuthStateStore, loadAuthState, type AuthStateStore } from "./auth-state";
export { ENVELOPE_FORMAT, encodeEnvelope, parseEnvelope } from "./envelope";
export {
  addressJid,
  contactAddress,
  contentOf,
  normalizeSentElsewhere,
  normalizeUpdates,
  normalizeUpsert,
  receiptOf,
  type NormalizeOptions,
} from "./normalize";
export { ChoiceMemory, applyChoices, choicesOf, foldTitle, listedNumber, type ChoiceMemoryOptions, type OfferedChoice } from "./choices";
export { chatHistory, historyMessage, type HistoryAnchor, type WhatsAppWebHistoryMessage } from "./history";
export {
  DISCONNECT,
  disconnectCode,
  type BaileysAuthState,
  type BaileysConnectionUpdate,
  type BaileysHistorySet,
  type BaileysPresence,
  type BaileysLogger,
  type BaileysMessage,
  type BaileysMessageKey,
  type BaileysMessageUpdate,
  type BaileysModule,
  type BaileysSocket,
} from "./baileys-port";
