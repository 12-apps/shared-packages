/** `null` until the row has been measured (a server render, jsdom, a hidden parent). */
export type ChoiceLayout = 'columns' | 'stacked' | null;

/** Between the options, in spacing units, when the caller names no gap. */
export const CHOICE_ROW_GAP = 1;

/**
 * How far over the row the options may be and still count as fitting: what the
 * columns lose to the browser's own grain (1/64px each), so a row as wide as its
 * options is no misfit. Any more and a label that ends in an ellipsis is cut.
 */
export const FIT_TOLERANCE_PX = 1 / 32;

/** How many columns a row of `count` options has when they fit: one each, or 1, a row that only stacks. */
export const choiceColumns = (count: number, longerLine = false): number =>
  count === 2 || (longerLine && count > 2) ? count : 1;

/** What `columns` equal columns take when the widest option fills its own. */
export const lineWidth = (widest: number, gap: number, columns: number): number => widest * columns + gap * (columns - 1);

/** Whether equal columns hold every option on one line, in `room`, all exact (the web's computed styles). */
export const fitsSideBySide = (widest: number, gap: number, room: number, columns = 2): boolean =>
  lineWidth(widest, gap, columns) <= room + FIT_TOLERANCE_PX;

/** What a `mainFirst` line takes: each option at its own width. */
export const labelsWidth = (widths: readonly number[], gap: number): number =>
  widths.reduce((sum, width) => sum + width, gap * (widths.length - 1));

/** The options as drawn: the main one, given first, is last on a line and stays on top of a stack. */
export const drawnOrder = <T>(options: readonly T[], mainLast: boolean): readonly T[] => (mainLast ? [...options].reverse() : options);

/** What a `mainFirst` row says of itself; nothing on any other row. */
export const layoutName = (mainFirst: boolean, stacked: boolean): { 'data-layout'?: 'line' | 'stack' } =>
  mainFirst ? { 'data-layout': stacked ? 'stack' : 'line' } : {};

/** The cap of a row of `count` options: `maxWidth` for one that can be a line, half of it for one option, none for one that only stacks. */
export function choiceRowMaxWidth(count: number, maxWidth: number | undefined, columns = choiceColumns(count)): number | undefined {
  if (maxWidth === undefined || (count > 2 && columns === 1)) return undefined;
  return count === 1 ? maxWidth / 2 : maxWidth;
}

/** The `data-*` a caller passes with the group: everything else outside the contract is dropped. */
export function dataAttributes(props: object): Record<string, string> {
  return Object.fromEntries(
    Object.entries(props)
      .filter(([name, value]) => name.startsWith('data-') && name !== 'data-testid' && value !== undefined && value !== null)
      .map(([name, value]) => [name, String(value)]),
  );
}
