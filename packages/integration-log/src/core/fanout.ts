/**
 * Fan-out with per-sink isolation.
 *
 * Every sink gets the record in its own promise, raced against its own
 * timeout. A sink that throws synchronously, rejects, or never settles is
 * counted and left behind: it cannot stop the next sink, and it cannot stop
 * the caller, who never awaits any of this.
 *
 * A write that times out is counted `timedOut` and abandoned; if it lands
 * later, nothing counts it again. Internal: nothing here is exported from
 * the package, so no caller can hand a sink an unredacted record through it.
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
async function deliverToSink(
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

function deepFreeze<T>(value: T): T {
  if (value !== null && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const child of Object.values(value)) deepFreeze(child);
  }
  return value;
}

/**
 * Each sink gets its OWN deep-frozen copy: a sink that mutates the record
 * (or keeps it and mutates it later) cannot change what the next sink sees.
 */
function copyFor(record: IntegrationAttempt): IntegrationAttempt {
  return deepFreeze(structuredClone(record));
}

async function deliverCopy(sink: IntegrationLogSink, record: IntegrationAttempt, timeoutMs: number): Promise<SinkOutcome> {
  let copy: IntegrationAttempt;
  try {
    copy = copyFor(record);
  } catch (error) {
    return { sink: sink.name, result: 'failed', error };
  }
  return deliverToSink(sink, copy, timeoutMs);
}

/** Deliver one record to every sink at once. Never rejects. */
export function fanOut(
  sinks: readonly IntegrationLogSink[],
  record: IntegrationAttempt,
  timeoutMs: number,
): Promise<readonly SinkOutcome[]> {
  return Promise.all(sinks.map((sink) => deliverCopy(sink, record, timeoutMs)));
}
