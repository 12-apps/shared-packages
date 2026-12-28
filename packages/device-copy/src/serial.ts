/**
 * Tasks run one at a time, in the order they were queued: a slow
 * first sync can never land over a later one. A task that fails is reported
 * and the queue carries on.
 */
export interface SerialQueue {
  run(task: () => Promise<void>): void;
  /** Resolves once every task queued so far has settled. */
  idle(): Promise<void>;
}

export function serialQueue(onError: (error: unknown) => void = () => undefined): SerialQueue {
  let tail: Promise<void> = Promise.resolve();
  return {
    run: (task) => {
      tail = tail.then(task).catch(onError);
    },
    idle: () => tail,
  };
}
