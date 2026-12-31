/**
 * The rejections nobody handled while `run` ran: what a host's global error
 * handler gets. The runner's own listener is set aside meanwhile, since it
 * would fail the run for the very error the test expects.
 */
import { setImmediate as nextTurn } from 'node:timers/promises';

export async function unhandledDuring(run: () => Promise<void>): Promise<unknown[]> {
  const reached: unknown[] = [];
  const others = process.listeners('unhandledRejection');
  const note = (reason: unknown): void => void reached.push(reason);
  process.removeAllListeners('unhandledRejection');
  process.on('unhandledRejection', note);
  try {
    await run();
    // Node tells of an unhandled rejection once the turn it happened in is over.
    await nextTurn();
  } finally {
    process.off('unhandledRejection', note);
    for (const other of others) process.on('unhandledRejection', other);
  }
  return reached;
}
