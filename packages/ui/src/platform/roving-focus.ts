/**
 * WHERE A KEY MOVES THE FOCUS IN A LIST OF STOPS.
 *
 * A tab list and a menu move their focus the same way on the web (MUI's
 * `Tabs` and `MenuList`): the forward key goes to the next stop that is on and
 * round to the first after the last, the back key to the previous one and round
 * to the last, Home to the first and End to the last. A stop that is off is
 * passed over. With nothing focused yet (`from` -1), forward lands on the first
 * and back on the last, as `MenuList` does.
 */

/** The keys that go back and forward: `['ArrowUp', 'ArrowDown']` down a column, `['ArrowLeft', 'ArrowRight']` along a row. */
export type RovingKeys = readonly [back: string, forward: string];

export const COLUMN_KEYS: RovingKeys = ['ArrowUp', 'ArrowDown'];
export const ROW_KEYS: RovingKeys = ['ArrowLeft', 'ArrowRight'];

/**
 * The index of the stop `key` moves the focus to from index `from`, among the
 * indices in `on` (ascending, those that can take it); `undefined` for a key
 * that does not move it, or when no stop is on.
 */
export function rovingTarget(on: readonly number[], from: number, key: string, [back, forward]: RovingKeys): number | undefined {
  if (key === 'Home') return on[0];
  if (key === 'End') return on[on.length - 1];
  if (key === forward) return on.find((index) => index > from) ?? on[0];
  if (key === back) return on.filter((index) => index < from).pop() ?? on[on.length - 1];
  return undefined;
}
