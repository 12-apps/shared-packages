import type { VideoFailureCause, VideoUploadProblem } from '../problems';

/**
 * What the browser half can say that the server cannot: the failures that happen
 * on the way (no connection, a session that ended, a file the browser could not
 * read) and not in the server's own words.
 */
export type WebOnlyFailureKind = 'network_lost' | 'offline' | 'session_expired' | 'unavailable' | 'unreadable_file' | 'video_gone' | 'status_unreachable' | 'conversion_slow';

/** Every WHY a person may be told: the server's refusals, the conversion's causes, the web-only ones. */
export type WebFailureKind = VideoUploadProblem | VideoFailureCause | WebOnlyFailureKind;

/** One sentence for each. */
export type WebVideoUploadMessages = Readonly<Record<WebFailureKind, string>>;

/** The sentences only the browser half writes, in one language. */
export type WebOnlyMessages = Readonly<Record<WebOnlyFailureKind, string>>;

/** Both languages the package writes. */
export type VideoUploadLocale = 'pt-BR' | 'en-US';

/** The four buttons the package words itself, in one language. */
export interface VideoUploadActionLabels {
  /** "Remove video": forgets a ready or converting video. */
  remove: string;
  /** "Cancel upload": stops a send. */
  cancel: string;
  /** "Try again". */
  retry: string;
  /** "Close": hides a failure. */
  dismiss: string;
}
