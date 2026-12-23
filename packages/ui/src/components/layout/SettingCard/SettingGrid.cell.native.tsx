import * as React from 'react';
import { View, type ViewStyle } from 'react-native';

import { bodyTextLook } from './SettingCard.look.native';
import { NO_COLUMNS, SettingCellContext, useHeldRow } from './SettingGrid.context.native';
import { renderTextChildren } from '../../../platform/text-children';
import { useUiTheme } from '../../../provider/use-ui-theme.native';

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

interface CellProps {
  width: ViewStyle['width'];
  gap: number;
  children: React.ReactNode;
}

/**
 * One child of a `SettingGrid`: a column wide, or the whole row while a card in
 * it is open. A child that is a component drawing several cards is one child to
 * React and several to a CSS grid, so there the cell is no box at all and each
 * card is a column wide itself. Cards with anything else beside them stay in
 * the one column, stacked. The child stays where it is in the tree either
 * way and at every width, so an open card keeps its draft.
 */
export function SettingGridCell({ width, gap, children }: CellProps): React.JSX.Element {
  const theme = useUiTheme();
  // A card open in a grid inside this cell widens this one too, as the web's `:has()` does.
  const { held, holdRow } = useHeldRow(React.useContext(SettingCellContext)?.holdRow);
  const { cell, cards, join, settle } = useSeveralCards();
  const several = cards.length > 0;
  const columnWidth = several ? width : undefined;
  const context = React.useMemo(
    () => ({ fills: true, columns: cards, width: columnWidth, holdRow, join, settle }),
    [cards, columnWidth, holdRow, join, settle],
  );
  return (
    <SettingCellContext.Provider value={context}>
      <View ref={cell} style={several ? { display: 'contents' } : { width: held ? '100%' : width, gap }}>
        {renderTextChildren(children, bodyTextLook(theme))}
      </View>
    </SettingCellContext.Provider>
  );
}
