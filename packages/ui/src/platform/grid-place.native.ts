import * as React from 'react';
import type { View, ViewStyle } from 'react-native';

import { useKeptNode } from './control-press';

type HoldRow = () => () => void;

/**
 * What a cell of a native grid (`SettingGrid`, `CardGrid`) tells the cards in
 * it. The web needs none of this: its grids give every box in them a column,
 * and `SettingGrid`'s finds an open card with `:has()`.
 */
export interface GridCellInfo {
  /** Whether a card here is the cell's own content, and so fills its height. */
  fills: boolean;
  /** Whether what holds an open card takes the whole row of this grid. */
  opensToRow: boolean;
  /** The cards that take a column EACH: a component that draws several puts them all in one cell. */
  columns: readonly string[];
  /** One column's width. */
  width?: ViewStyle['width'];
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

/** Whether something in here holds the whole row, and how to hold it: here and in all that is `around`. */
export function useHeldRow(around: HoldRow | undefined): { held: boolean; holdRow: HoldRow } {
  const [holds, setHolds] = React.useState(0);
  const holdRow = React.useCallback(() => {
    setHolds((count) => count + 1);
    const release = around?.();
    return () => {
      setHolds((count) => count - 1);
      release?.();
    };
  }, [around]);
  return { held: holds > 0, holdRow };
}

interface GridPlace {
  /** For the card's outer view: it hands the node to the host's ref too, as if that ref stood alone. */
  ref: React.RefCallback<View>;
  /** One column or the row, as tall as the row's tallest card, in a grid. Nothing anywhere else. */
  look: ViewStyle | null;
  /** The context for what the card holds: a card in there is not the cell's own, though an open one still takes the row. */
  inside: GridCellInfo | null;
}

function placeLook(cell: GridCellInfo | null, id: string, { held, fill }: { held: boolean; fill: boolean }): ViewStyle | null {
  if (cell?.columns.includes(id)) return { width: held && cell.opensToRow ? '100%' : cell.width };
  return fill && cell?.fills ? FILL : null;
}

/** A card's place in the grid around it, if any. `open` takes the whole row, with no frame drawn in one column. */
export function useGridPlace(host: React.ForwardedRef<View>, { open = false, fill = true } = {}): GridPlace {
  const cell = React.useContext(GridCellContext);
  const id = React.useId();
  const own = React.useRef<View>(null);
  const ref = useKeptNode(own, host);
  const { held, holdRow } = useHeldRow(cell?.holdRow);
  const inGrid = cell !== null;
  const join = cell?.join;
  React.useLayoutEffect(() => join?.(id, own), [id, join]);
  React.useLayoutEffect(() => cell?.settle?.());
  React.useLayoutEffect(() => (open && inGrid ? holdRow() : undefined), [open, inGrid, holdRow]);
  const inside = React.useMemo(() => (inGrid ? { fills: false, opensToRow: false, columns: NO_COLUMNS, holdRow } : null), [inGrid, holdRow]);
  return { ref, look: placeLook(cell, id, { held, fill }), inside };
}
