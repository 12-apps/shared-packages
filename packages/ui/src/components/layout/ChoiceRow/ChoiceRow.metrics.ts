/** Between the options, in spacing units, when the caller names no gap. */
export const CHOICE_ROW_GAP = 1;

/** How far over the row two options may be and still count as fitting: less than a px anybody sees. */
export const FIT_TOLERANCE_PX = 0.5;

/** Whether two equal columns hold both options on one line: the widest one twice, and the gap, in `room`. */
export const fitsSideBySide = (widest: number, gap: number, room: number): boolean =>
  widest * 2 + gap <= room + FIT_TOLERANCE_PX;

/** The cap of a row of `count` options: `maxWidth` for two, half of it for one, none from three up. */
export function choiceRowMaxWidth(count: number, maxWidth: number | undefined): number | undefined {
  if (maxWidth === undefined || count > 2) return undefined;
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
