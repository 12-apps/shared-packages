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
  setTimeout: (run, ms) => {
    const handle = setTimeout(run, ms);
    // A pending hold or history deadline never keeps a short-lived host process alive.
    (handle as { unref?: () => void }).unref?.();
    return handle;
  },
  clearTimeout: (handle) => clearTimeout(handle as ReturnType<typeof setTimeout>),
};
