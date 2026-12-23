/**
 * What the install prompt says to its callers, on every platform.
 *
 * Shared by `install-prompt.ts` (a browser) and `install-prompt.native.ts` (a
 * device), so the two cannot answer in different shapes.
 */

/** The diagnostic's message. Hosts filter on it, so it has one spelling. */
export const NOTHING_TO_OFFER = "install-invite: nothing to offer";

/** The non-standard event Chromium fires when the app is installable. */
export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

/**
 * A pre-React capture the host may install from an inline script in its HTML.
 *
 * It exists because this hook usually CANNOT be early enough: if the invite
 * first mounts on a confirmation screen, `beforeinstallprompt` fired pages ago.
 * The stash is the only bridge. Absent is fine — the listeners below still
 * catch a browser that re-evaluates installability later.
 */
export interface EarlyInstallStash {
  event: BeforeInstallPromptEvent | null;
  firedAt: number | null;
  installedAt: number | null;
}

/** What, if anything, this browser can be offered. */
export type InstallOffer =
  /** Chromium held a prompt for us — a real one-tap install. */
  | "prompt"
  /** Any iOS browser: no API, so all we have is the manual instruction. */
  | "ios-instructions"
  /** Nothing to offer: already installed, unsupported, or dismissed. */
  | "none";

export interface InstallPromptState {
  offer: InstallOffer;
  /** Opens the browser's own installer. Only meaningful for `"prompt"`. */
  install: () => Promise<void>;
  /** Hides the invite for the rest of this session. */
  dismiss: () => void;
}

export interface UseInstallPromptOptions {
  /**
   * The host's own gate. An app that is only installable on certain origins
   * passes `false` elsewhere, which keeps the hook inert without the caller
   * having to break the rules of hooks.
   */
  enabled: boolean;
  /**
   * Told, once per mount, WHY the invite declined to appear.
   *
   * This failure is silent by nature: nothing throws, so a broken invite looks
   * exactly like a healthy page. Wire it to whatever the host reports with —
   * `reportWarning` from `@12-apps/observability-frontend`, for instance.
   */
  onDiagnostic?: (message: string, context: Record<string, unknown>) => void;
}
