import { VIDEO_FAILURE_CAUSES, type VideoFailureCause, type VideoFailureReason } from '../problems';
import type { VideoUploadProblem } from '../problems';
import type { WebFailureKind, WebVideoUploadMessages } from './copy';

/** What a person is told, and whether doing the same thing again can work. */
export interface WebVideoFailure {
  /** WHY, as a stable word a host can switch on. */
  kind: WebFailureKind;
  /** The finished sentence. */
  message: string;
  /**
   * Can `retry()` help? True for what may pass by itself (the connection, the
   * server being unreachable, a session the person signs in to again); false for
   * what the same file will meet again (too big, not a video, a full account).
   */
  retryable: boolean;
}

/** Refusals and failures that may pass on a second try: nothing about the file or the account is wrong. */
const TRANSIENT: ReadonlySet<WebFailureKind> = new Set<WebFailureKind>([
  'network_lost',
  'offline',
  'unavailable',
  'source_unreachable',
  'session_expired',
  'status_unreachable',
  'conversion_slow',
]);

/** A failure of `kind`, in the sentence `messages` has for it. */
export function failureOf(kind: WebFailureKind, messages: WebVideoUploadMessages): WebVideoFailure {
  return { kind, message: messages[kind], retryable: TRANSIENT.has(kind) };
}

function isCause(value: unknown): value is VideoFailureCause {
  return typeof value === 'string' && (VIDEO_FAILURE_CAUSES as readonly string[]).includes(value);
}

/**
 * The failure a `failed` state means. A cause this version knows gives its exact
 * sentence; one it does not (a newer server) is ignored and the reason's generic
 * sentence is used, so an old client never shows a blank.
 */
export function failureOfState(
  state: { reason: VideoFailureReason; cause?: unknown },
  messages: WebVideoUploadMessages,
): WebVideoFailure {
  const kind: WebFailureKind = isCause(state.cause) ? state.cause : state.reason;
  return failureOf(kind, messages);
}

/** The problem a refusal body names, if it names one this version knows. */
export function problemOf(body: unknown, known: readonly VideoUploadProblem[]): VideoUploadProblem | null {
  const problem = (body as { problem?: unknown } | null)?.problem;
  return typeof problem === 'string' && (known as readonly string[]).includes(problem)
    ? (problem as VideoUploadProblem)
    : null;
}
