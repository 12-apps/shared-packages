import type { AttemptOutcome } from '@12-apps/integration-log';

/**
 * Every user-facing string of the diagnostics screen: REQUIRED, with no
 * defaults (the copy-portability doctrine). A pt-BR host passes
 * {@link PT_BR_INTEGRATION_DIAGNOSTICS_MESSAGES} from `./pt-BR` by hand, one
 * reviewable line; an English host passes the `./en-US` pack.
 *
 * Functions rather than template strings where a value is interpolated, so a
 * translation can reorder freely. Formatting of times and durations is copy
 * too: the reader's locale decides how `07:41:03` is written.
 */
export interface IntegrationDiagnosticsMessages {
  title: string;
  copyForSupport: string;
  copied: string;
  copyFailed: string;

  windowLabel: string;
  windowOption: (hours: number) => string;
  tenantFilterLabel: string;
  allTenants: string;
  integrationFilterLabel: string;
  allIntegrations: string;

  loading: string;
  loadFailed: string;
  retry: string;
  loadMore: string;
  /** Nothing failed in the chosen window: "Nenhuma falha nas últimas 24 h". */
  empty: (hours: number) => string;
  /** The empty state's next step, a wider window: "Ver 24 h". */
  widenWindow: (hours: number) => string;

  failureCount: (count: number) => string;
  /** How long ago, from milliseconds: "há 3 min". */
  ago: (elapsedMs: number) => string;
  /** The grouping key's error class; `null` when the attempts carried no structured error. */
  errorClass: (errorClass: string | null) => string;

  back: string;
  /** Names the detail's two tabs for a screen reader. */
  tabsLabel: string;
  tabExchange: string;
  tabTimeline: string;
  requestSent: string;
  responseReceived: string;
  /** An inbound delivery reverses the arrows: we received the request and sent the response. */
  requestReceived: string;
  responseSent: string;
  noBody: string;
  noResponse: string;
  httpStatus: (status: number) => string;
  durationMs: (ms: number) => string;
  time: (at: Date) => string;
  attemptNumber: (attempt: number) => string;
  outcome: Readonly<Record<AttemptOutcome, string>>;
  /**
   * Under an inbound attempt we REFUSED (a webhook whose signature did not
   * verify): anyone can post to a webhook URL, so the row must never read as
   * the provider's own call.
   */
  refusedInbound: string;
  attemptLoadFailed: string;
  attemptMissing: string;
  /** Heads the open group's attempts: how many are listed of the group's count ("8 tentativas"). */
  groupAttempts: (listed: number, total: number) => string;
  /** Names the open group's list of attempts for a screen reader. */
  groupAttemptsLabel: string;
  /** Under the list when the group holds more than the screen reads: only the newest are listed. */
  groupAttemptsTruncated: (listed: number) => string;
  /** None of the group's attempts were among the rows scanned (a busier error of the same operation filled them). */
  groupAttemptsUnread: string;

  correlationLabel: string;
  noCorrelation: string;
  timelineLoadFailed: string;
  timelineEmpty: string;
}
