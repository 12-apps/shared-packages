import type { VideoUploadActionLabels, WebOnlyMessages } from './copy';

/** The sentences only the browser half writes, in en-US. The server's refusals come from the root pack. */
export const EN_US_WEB_ONLY_MESSAGES: WebOnlyMessages = {
  network_lost: 'The connection dropped while sending. Check your internet and try again.',
  offline: 'No internet connection. Try again once it is back.',
  session_expired: 'Your session ended. Sign in again and try once more.',
  unavailable: 'We could not reach the server right now. Try again in a moment.',
  unreadable_file: 'That file could not be read. Choose the video again.',
};

/** The package's own button words, in en-US. */
export const EN_US_ACTION_LABELS: VideoUploadActionLabels = {
  remove: 'Remove video',
  cancel: 'Cancel upload',
  retry: 'Try again',
  dismiss: 'Close',
};
