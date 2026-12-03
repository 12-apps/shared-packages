/**
 * Fan-out with per-sink isolation.
 *
 * Every sink gets the record in its own promise, raced against its own
 * timeout. A sink that throws synchronously, rejects, or never settles is
 * counted and left behind: it cannot stop the next sink, and it cannot stop
 * the caller, who never awaits any of this.
 */
import type { IntegrationLogSink } from './ports';
import type { IntegrationAttempt } from './types';

export type SinkResult = 'written' | 'failed' | 'timedOut';

export interface SinkOutcome {
  readonly sink: string;
  readonly result: SinkResult;
  readonly error?: unknown;
}

async function writeOnce(sink: IntegrationLogSink, record: IntegrationAttempt): Promise<SinkOutcome> {
  try {
    await sink.write(record);
    return { sink: sink.name, result: 'written' };
  } catch (error) {
    return { sink: sink.name, result: 'failed', error };
  }
}

/** Deliver one record to one sink, bounded by `timeoutMs`. Never rejects. */
export async function deliverToSink(
  sink: IntegrationLogSink,
  record: IntegrationAttempt,
  timeoutMs: number,
): Promise<SinkOutcome> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<SinkOutcome>((resolve) => {
    timer = setTimeout(() => resolve({ sink: sink.name, result: 'timedOut' }), timeoutMs);
    // A hanging sink must not keep a process alive at shutdown.
    (timer as { unref?: () => void }).unref?.();
  });
  try {
    return await Promise.race([writeOnce(sink, record), timeout]);
  } finally {
    clearTimeout(timer);
  }
}

/** Deliver one record to every sink at once. Never rejects. */
export function fanOut(
  sinks: readonly IntegrationLogSink[],
  record: IntegrationAttempt,
  timeoutMs: number,
): Promise<readonly SinkOutcome[]> {
  return Promise.all(sinks.map((sink) => deliverToSink(sink, record, timeoutMs)));
}
