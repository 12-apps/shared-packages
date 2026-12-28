/**
 * THE CONTRACT BOTH RENDERERS HONOUR — and nothing else.
 *
 * Imports no MUI and no react-native, on purpose: it ships in both
 * declaration outputs. The web adds `className` and `sx` in
 * `NotificationStatusNotice.types.ts`; the native side adds `style` in
 * `NotificationStatusNotice.types.native.ts`.
 */

/**
 * Where a reader stands with this browser's notifications.
 *
 * - `enabled` — they will be notified here.
 * - `disabled` — they are not, and this page CAN ask: one tap raises the
 *   browser's own permission prompt.
 * - `blocked` — they are not, and this page can NOT ask: the browser refused
 *   once and only the reader can undo that, in the browser's own settings.
 * - `unavailable` — they are not, and nothing will change it here: the browser
 *   has no web push, or the host cannot send it.
 */
export type NotificationStatus = 'enabled' | 'disabled' | 'blocked' | 'unavailable';

export interface NotificationStatusNoticeBaseFields {
  /** The one sentence that states the reader's situation. */
  title: string;
  /** What that situation means for them — e.g. what they will miss. */
  description?: string;
  /** Test id of the root; parts derive from it (`-enable`, `-steps`, …). */
  dataTestId?: string;
}

export interface EnabledNoticeBaseProps extends NotificationStatusNoticeBaseFields {
  status: 'enabled';
}

export interface DisabledNoticeBaseProps extends NotificationStatusNoticeBaseFields {
  status: 'disabled';
  /** The action's label, e.g. "Turn on notifications". */
  enableLabel: string;
  /**
   * Ask for the permission. Call the browser's `requestPermission` from HERE:
   * a browser only shows its prompt inside a user gesture.
   */
  onEnable: () => void;
  /** The request is in flight — the action shows a spinner and cannot be pressed twice. */
  pending?: boolean;
}

export interface BlockedNoticeBaseProps extends NotificationStatusNoticeBaseFields {
  status: 'blocked';
  /** The disclosure's label, e.g. "Turn them back on". */
  stepsToggleLabel: string;
  /**
   * How to lift the block in THIS reader's browser, one step per entry, in
   * order. The host picks them — `detectNotificationBrowser` says which
   * browser it is looking at — because the words are the host's.
   */
  steps: readonly string[];
  /** Start with the steps showing. Defaults to collapsed. */
  defaultStepsOpen?: boolean;
}

export interface UnavailableNoticeBaseProps extends NotificationStatusNoticeBaseFields {
  status: 'unavailable';
}

export type NotificationStatusNoticeBaseProps =
  | EnabledNoticeBaseProps
  | DisabledNoticeBaseProps
  | BlockedNoticeBaseProps
  | UnavailableNoticeBaseProps;

/** The browser families whose permission settings differ enough to need their own steps. */
export type NotificationBrowserFamily =
  | 'chrome'
  | 'edge'
  | 'firefox'
  | 'safari'
  | 'samsung'
  | 'opera'
  | 'other';

export type NotificationPlatform = 'ios' | 'android' | 'desktop';

export interface NotificationBrowser {
  family: NotificationBrowserFamily;
  platform: NotificationPlatform;
}
