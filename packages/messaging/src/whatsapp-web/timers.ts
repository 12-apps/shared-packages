/**
 * The timer pair the session's deadlines run on: a history request's timeout and
 * the longest an echo-suspect event is held. Injectable so a test fires them by
 * hand; every timer set here is cleared once what it guards settles.
 */
export interface WhatsAppWebTimers {
  setTimeout(run: () => void, ms: number): unknown;
  clearTimeout(handle: unknown): void;
}

export const systemTimers: WhatsAppWebTimers = {
  setTimeout: (run, ms) => setTimeout(run, ms),
  clearTimeout: (handle) => clearTimeout(handle as ReturnType<typeof setTimeout>),
};
