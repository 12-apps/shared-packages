import * as React from 'react';
import { View, type ViewStyle } from 'react-native';

import { GridCellContext, NO_COLUMNS, useHeldRow } from './grid-place.native';

/** What a browser and a device's own tree (React Native 0.82 on) both tell of a view. */
interface DrawnNode {
  nodeName?: string;
  childNodes?: ArrayLike<DrawnNode>;
}

/** What is drawn straight into a view. A dialog that is open there covers the screen and takes no place in it. */
function drawnIn(view: View): DrawnNode[] {
  const { childNodes } = view as unknown as DrawnNode;
  return Array.from(childNodes ?? []).filter(({ nodeName }) => !nodeName?.includes('ModalHostView'));
}

type Joined = ReadonlyMap<string, React.RefObject<View | null>>;

/**
 * The cards of a cell that holds several and nothing else: what the web's grid
 * would give a column each. With anything else among them there are none, since
 * a view of the host's cannot be given a column's width from here.
 */
function severalCards(cell: View, joined: Joined): readonly string[] {
  const drawn = drawnIn(cell);
  const cards = [...joined].filter(([, { current }]) => drawn.includes(current as unknown as DrawnNode));
  return cards.length > 1 && cards.length === drawn.length ? cards.map(([id]) => id) : NO_COLUMNS;
}

const sameIds = (one: readonly string[], other: readonly string[]): boolean =>
  one.length === other.length && one.every((id, at) => id === other[at]);

function useSeveralCards() {
  const cell = React.useRef<View>(null);
  const joined = React.useRef(new Map<string, React.RefObject<View | null>>());
  const [cards, setCards] = React.useState(NO_COLUMNS);
  const [, setLeft] = React.useState(0);
  const settle = React.useCallback((): void => {
    // The cards of the first commit are in before the cell is: it looks at them all at once, below.
    if (!cell.current) return;
    const next = severalCards(cell.current, joined.current);
    setCards((now) => (sameIds(now, next) ? now : next));
  }, []);
  React.useLayoutEffect(settle);
  const join = React.useCallback(
    (id: string, card: React.RefObject<View | null>) => {
      joined.current.set(id, card);
      settle();
      return () => {
        joined.current.delete(id);
        // What goes is still drawn at this point: the cell looks again once it is gone.
        setLeft((count) => count + 1);
      };
    },
    [settle],
  );
  return { cell, cards, join, settle };
}

interface GridCellProps {
  /** One column's width. */
  width: ViewStyle['width'];
  /** The whole row's width in px, once it is known: for a column that is all of it. */
  row?: number;
  /** The cell's own look while it is a box. */
  style?: ViewStyle;
  /** Whether a card in it fills its height. */
  fills?: boolean;
  /** The width it takes while a card in it is open: the whole row. One column still, when there is none. */
  openWidth?: ViewStyle['width'];
  /** Whether a card that a card or a grid in it holds opens it too, however deep. */
  opensHolder?: boolean;
  /** Keeps the cards of a component that draws several in this one cell, stacked. */
  stacks?: boolean;
  children: React.ReactNode;
}

/**
 * One child of a native grid, a column wide. A child that is a component
 * drawing several cards is one child to React and several to a CSS grid, so
 * there the cell is no box at all and each card is a column wide itself: every
 * card that calls `useGridPlace` and takes its `look`. Cards with anything else
 * beside them stay in the one column, stacked. The child stays where it is in
 * the tree either way and at every width, so an open card keeps its draft.
 */
export function GridCell(props: GridCellProps): React.JSX.Element {
  const { width, row, style, fills = false, openWidth, opensHolder = false, stacks = false, children } = props;
  // A card open in a grid inside this cell is held by the cells around it, as the web's `:has()` finds it, and is no item of theirs.
  const around = React.useContext(GridCellContext)?.holdRow;
  const holdAround = React.useCallback(() => around?.() ?? (() => undefined), [around]);
  const { held, holdRow } = useHeldRow(holdAround, !opensHolder);
  const { cell, cards, join, settle } = useSeveralCards();
  const several = cards.length > 0;
  const columnWidth = several ? width : undefined;
  const context = React.useMemo(
    () => ({ fills, openWidth, opensHolder, columns: cards, width: columnWidth, row, holdRow, join: stacks ? undefined : join, settle }),
    [fills, openWidth, opensHolder, cards, columnWidth, row, holdRow, stacks, join, settle],
  );
  return (
    <GridCellContext.Provider value={context}>
      <View ref={cell} style={several ? { display: 'contents' } : [style, { width: (held && openWidth) || width }]}>
        {children}
      </View>
    </GridCellContext.Provider>
  );
}
