import * as React from 'react';
import { StyleSheet, type StyleProp, type View, type ViewStyle } from 'react-native';

import { useKeptNode } from './control-press';

/** `own`: the card asking is the grid's own item, not something that a card or a grid in it holds. */
type HoldRow = (own?: boolean) => () => void;

/**
 * What a cell of a native grid (`SettingGrid`, `CardGrid`) tells the cards in
 * it. The web needs none of this: its grids give every box in them a column,
 * and `SettingGrid`'s finds an open card with `:has()`.
 */
export interface GridCellInfo {
  /** Whether a card here fills the height: it is the cell's own content, or only in a card that does not fill it itself. */
  fills: boolean;
  /** The width of an open card here: the whole row. Nothing in a grid that gives it none. */
  openWidth?: ViewStyle['width'];
  /** Whether what holds an open card takes that width too, as `SettingGrid`'s `:has()` has it on the web. */
  opensHolder: boolean;
  /** The cards that take a column EACH: a component that draws several puts them all in one cell. */
  columns: readonly string[];
  /** One column's width. */
  width?: ViewStyle['width'];
  /** The whole row's width in px, once it is known. */
  row?: number;
  /** Gives the row to whatever holds the caller, until the returned call: an open card asks, however deep it is. */
  holdRow: HoldRow;
  /** Tells the cell of a card in it, until the returned call. By ref: a browser's view becomes another element with another role. */
  join?: (id: string, card: React.RefObject<View | null>) => () => void;
  /** Has the cell look again at what is in it: what draws a card may have drawn something beside it. */
  settle?: () => void;
}

export const GridCellContext = React.createContext<GridCellInfo | null>(null);

export const NO_COLUMNS: readonly string[] = [];

const FILL: ViewStyle = { flexGrow: 1 };

/** Whether something in here holds the whole row, and how to hold it: here, unless `ownOnly` and it is no item of this grid, and in all that is `around`. */
export function useHeldRow(around: HoldRow | undefined, ownOnly = false): { held: boolean; holdRow: HoldRow } {
  const [holds, setHolds] = React.useState(0);
  const holdRow = React.useCallback<HoldRow>((own = false) => {
    const taken = own || !ownOnly ? 1 : 0;
    setHolds((count) => count + taken);
    const release = around?.(own);
    return () => {
      setHolds((count) => count - taken);
      release?.();
    };
  }, [around, ownOnly]);
  return { held: holds > 0, holdRow };
}

interface GridPlace {
  /** For the card's outer view: it hands the node to the host's ref too, as if that ref stood alone. */
  ref: React.RefCallback<View>;
  /** The host's style, and the card's place in a grid: one column or the row, as tall as the row's tallest card. Last of the outer view's styles. */
  look: StyleProp<ViewStyle>;
  /** The context for what the card holds: a card in there takes no column, though an open one still takes the row. */
  inside: GridCellInfo | null;
}

/** What sets a card's width in a row that wraps, and nothing in a CSS grid; and the sides, which `inColumn` works out. */
const ROW_KEYS = [
  'flex', 'flexGrow', 'flexShrink', 'flexBasis', 'minWidth', 'maxWidth',
  'marginStart', 'marginEnd', 'marginInline', 'marginInlineStart', 'marginInlineEnd', 'marginHorizontal',
] as const;

/** A length in px, a percentage being of the column. Nothing for what cannot be told from here. */
function inPx(length: unknown, column: number): number | undefined {
  if (typeof length === 'number') return length;
  const share = typeof length === 'string' && length.endsWith('%') ? parseFloat(length) : NaN;
  return Number.isNaN(share) ? undefined : (share * column) / 100;
}

/** The host's margins at the sides, the closest key first, as React Native reads them. */
function sideMargins(style: ViewStyle): { left: unknown; right: unknown } {
  const both = style.marginInline ?? style.marginHorizontal ?? style.margin;
  return {
    left: style.marginInlineStart ?? style.marginStart ?? style.marginLeft ?? both,
    right: style.marginInlineEnd ?? style.marginEnd ?? style.marginRight ?? both,
  };
}

/** The width a CSS grid gives an item in a column of `column` px. The right margin takes what is left, so the next card is in the next column. */
function boxInColumn(style: ViewStyle, column: number): ViewStyle {
  const margins = sideMargins(style);
  const left = inPx(margins.left, column) ?? 0;
  const right = inPx(margins.right, column) ?? 0;
  const wanted = inPx(style.width, column) ?? column - left - right;
  const width = Math.max(inPx(style.minWidth, column) ?? 0, Math.min(inPx(style.maxWidth, column) ?? Infinity, wanted));
  const spare = Math.max(0, column - left - width - right);
  const marginLeft = margins.left === 'auto' ? spare / (margins.right === 'auto' ? 2 : 1) : left;
  return { width, marginLeft, marginRight: column - marginLeft - width };
}

/**
 * The host's style on a card that is an item of the row itself. It keeps to its
 * column, as an item of a CSS grid does: flex keys do nothing to it there, and a
 * percentage is of the column.
 */
function inColumn(host: StyleProp<ViewStyle>, width: ViewStyle['width'], row: number | undefined): ViewStyle {
  const style = StyleSheet.flatten(host);
  if (!style) return { width };
  const column = typeof width === 'number' ? width : row;
  const { left, right } = sideMargins(style);
  const sized = [style.width, style.minWidth, style.maxWidth, left, right].some((each) => each !== undefined);
  const placed: ViewStyle = { ...style, ...(sized && column !== undefined ? boxInColumn(style, column) : { width: style.width ?? width }) };
  for (const key of ROW_KEYS) delete placed[key];
  return placed;
}

interface PlaceOptions {
  /** The host's own style. */
  style?: StyleProp<ViewStyle>;
  /** Takes the whole row, with no frame drawn in one column. */
  open?: boolean;
  /** Whether the card fills its cell's height. One that does not leaves that to the cards it holds. */
  fill?: boolean;
}

function placeLook(cell: GridCellInfo | null, id: string, { style, open, held, fill }: PlaceOptions & { held: boolean }): StyleProp<ViewStyle> {
  if (cell?.columns.includes(id)) {
    const opened = cell.opensHolder ? held : open;
    return inColumn(style, (opened && cell.openWidth) || cell.width, cell.row);
  }
  return fill && cell?.fills ? [FILL, style] : style;
}

/** A card's place in the grid around it, if any. */
export function useGridPlace(host: React.ForwardedRef<View>, { style, open = false, fill = true }: PlaceOptions = {}): GridPlace {
  const cell = React.useContext(GridCellContext);
  const id = React.useId();
  const own = React.useRef<View>(null);
  const ref = useKeptNode(own, host);
  const { held, holdRow } = useHeldRow(cell?.holdRow);
  const inGrid = cell !== null;
  const join = cell?.join;
  const fills = !fill && cell?.fills === true;
  React.useLayoutEffect(() => join?.(id, own), [id, join]);
  React.useLayoutEffect(() => cell?.settle?.());
  React.useLayoutEffect(() => (open && inGrid ? holdRow(true) : undefined), [open, inGrid, holdRow]);
  const inside = React.useMemo(() => (inGrid ? { fills, opensHolder: false, columns: NO_COLUMNS, holdRow: () => holdRow() } : null), [inGrid, fills, holdRow]);
  return { ref, look: placeLook(cell, id, { style, open, held, fill }), inside };
}
