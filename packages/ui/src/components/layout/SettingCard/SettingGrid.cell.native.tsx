import * as React from 'react';
import { View, type ViewStyle } from 'react-native';

import { bodyTextLook } from './SettingCard.look.native';
import { SettingCellContext } from './SettingGrid.context.native';
import { renderTextChildren } from '../../../platform/text-children';
import { useUiTheme } from '../../../provider/use-ui-theme.native';

/**
 * One child of a `SettingGrid`: a column wide, or the whole row while a card in
 * it is open. The child stays where it is in the tree at every width, so an
 * open card keeps its draft when the columns change.
 */
export function SettingGridCell({ width, children }: { width: ViewStyle['width']; children: React.ReactNode }): React.JSX.Element {
  const theme = useUiTheme();
  // A card open in a grid inside this cell widens this one too, as the web's `:has()` does.
  const around = React.useContext(SettingCellContext)?.holdRow;
  const [holds, setHolds] = React.useState(0);
  const holdRow = React.useCallback(() => {
    setHolds((count) => count + 1);
    const release = around?.();
    return () => {
      setHolds((count) => count - 1);
      release?.();
    };
  }, [around]);
  const cell = React.useMemo(() => ({ fills: true, holdRow }), [holdRow]);
  return (
    <SettingCellContext.Provider value={cell}>
      <View style={{ width: holds > 0 ? '100%' : width }}>{renderTextChildren(children, bodyTextLook(theme))}</View>
    </SettingCellContext.Provider>
  );
}

/** Round what a card holds: a card in there is not the cell's own content, though an open one still takes its row. */
export function InsideCard({ children }: { children: React.ReactNode }): React.JSX.Element {
  const around = React.useContext(SettingCellContext);
  const inside = React.useMemo(() => (around ? { ...around, fills: false } : null), [around]);
  return <SettingCellContext.Provider value={inside}>{children}</SettingCellContext.Provider>;
}
