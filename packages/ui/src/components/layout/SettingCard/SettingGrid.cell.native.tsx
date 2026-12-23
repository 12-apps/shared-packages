import * as React from 'react';
import { View, type ViewStyle } from 'react-native';

import { bodyTextLook } from './SettingCard.look.native';
import { NO_COLUMNS, SettingCellContext, useHeldRow } from './SettingGrid.context.native';
import { renderTextChildren } from '../../../platform/text-children';
import { useUiTheme } from '../../../provider/use-ui-theme.native';

/** The view a view is drawn straight into: a browser and a device's own tree both name it. */
const drawnInto = (node: View): unknown => (node as unknown as { parentNode?: unknown }).parentNode;

/** The cards drawn straight into the cell, with no view of the host's between: what the web's grid would give a column each. */
function useOwnCards() {
  const cell = React.useRef<View>(null);
  const joined = React.useRef(new Map<string, View>());
  const [cards, setCards] = React.useState(NO_COLUMNS);
  const settle = React.useCallback((): void => {
    // The cards of the first commit are in before the cell is: it looks at them all at once, below.
    if (!cell.current) return;
    setCards([...joined.current].filter(([, node]) => drawnInto(node) === cell.current).map(([id]) => id));
  }, []);
  React.useLayoutEffect(settle, [settle]);
  const join = React.useCallback(
    (id: string, node: View) => {
      joined.current.set(id, node);
      settle();
      return () => {
        joined.current.delete(id);
        settle();
      };
    },
    [settle],
  );
  return { cell, cards, join };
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
 * card is a column wide itself. The child stays where it is in the tree either
 * way and at every width, so an open card keeps its draft.
 */
export function SettingGridCell({ width, gap, children }: CellProps): React.JSX.Element {
  const theme = useUiTheme();
  // A card open in a grid inside this cell widens this one too, as the web's `:has()` does.
  const { held, holdRow } = useHeldRow(React.useContext(SettingCellContext)?.holdRow);
  const { cell, cards, join } = useOwnCards();
  const several = cards.length > 1;
  const columns = several ? cards : NO_COLUMNS;
  const columnWidth = several ? width : undefined;
  const context = React.useMemo(
    () => ({ fills: true, columns, width: columnWidth, holdRow, join }),
    [columns, columnWidth, holdRow, join],
  );
  return (
    <SettingCellContext.Provider value={context}>
      <View ref={cell} style={several ? { display: 'contents' } : { width: held ? '100%' : width, gap }}>
        {renderTextChildren(children, bodyTextLook(theme))}
      </View>
    </SettingCellContext.Provider>
  );
}
