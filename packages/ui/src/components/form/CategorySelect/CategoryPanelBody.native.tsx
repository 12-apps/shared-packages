import * as React from 'react';
import { View, useWindowDimensions } from 'react-native';

import { bodyStyle, trayFloor, trayGapStyle } from './CategoryPanel.look.native';
import { rowHeight } from './CategoryRows.look.native';
import { useUiTheme } from '../../../provider/use-ui-theme.native';

/** A browser rounds what it lays out to parts of a pixel. */
const ROUNDING = 0.5;

interface CategoryPanelBodyProps {
  sheet: boolean;
  /** The picked chips, or `null` with nothing to pin. */
  tray: React.ReactNode;
  /** The list. */
  children: React.ReactNode;
  dataTestId: string;
}

/**
 * The tray over the list, in what the head and the footer leave. The list goes
 * down to one row, then the tray scrolls; a tray that would show less than one
 * line of a chip leaves its room to the list.
 */
export function CategoryPanelBody({ sheet, tray, children, dataTestId }: CategoryPanelBodyProps): React.JSX.Element {
  const theme = useUiTheme();
  const { fontScale } = useWindowDimensions();
  const [height, setHeight] = React.useState(Number.POSITIVE_INFINITY);
  const needed = rowHeight(theme, sheet) + trayFloor(theme, fontScale);
  const fits = height + ROUNDING >= needed;
  return (
    <View
      testID={`${dataTestId}-body`}
      style={bodyStyle}
      onLayout={(event) => setHeight(event.nativeEvent.layout.height)}
    >
      {fits ? tray : null}
      {children}
      {tray === null || fits ? null : <View style={trayGapStyle(needed)} />}
    </View>
  );
}
