import { createContext, useContext, useLayoutEffect } from 'react';
import type { ViewStyle } from 'react-native';

/**
 * What a native `SettingGrid`'s cell tells the cards in it. The web needs none
 * of this: its grid stretches an item, and finds an open card with `:has()`.
 */
interface SettingCell {
  /** Whether a card here is the cell's own content, and so fills its height. */
  fills: boolean;
  /** Gives the cell the whole row until the returned call: an open card asks, however deep it is. */
  holdRow: () => () => void;
}

export const SettingCellContext = createContext<SettingCell | null>(null);

const FILL: ViewStyle = { flexGrow: 1 };

/** As tall as the row's tallest card, in a grid; as tall as its content anywhere else. */
export const useCellFill = (): ViewStyle | null => (useContext(SettingCellContext)?.fills ? FILL : null);

/** Holds the whole row while `open`. In a layout effect, so no frame draws an open card in one column. */
export function useWholeRow(open: boolean): void {
  const holdRow = useContext(SettingCellContext)?.holdRow;
  useLayoutEffect(() => (open ? holdRow?.() : undefined), [open, holdRow]);
}
