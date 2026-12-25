import * as React from 'react';
import { PixelRatio, Platform, View, type LayoutChangeEvent, type ViewStyle } from 'react-native';

import { bodyTextLook } from './SettingCard.look.native';
import { SETTING_CARD, SETTING_GRID_GAP_UNITS } from './SettingCard.metrics';
import { partTestId } from './SettingCard.part-id';
import type { SettingGridProps } from './SettingCard.types.native';
import { flatChildren } from '../../../platform/flat-children';
import { GridCell } from '../../../platform/grid-cell.native';
import { GridCellContext, useGridPlace } from '../../../platform/grid-place.native';
import type { InlineLevel } from '../../../platform/inline-level';
import { laidOutSize } from '../../../platform/laid-out-size.native';
import { resolveTestId } from '../../../platform/test-id';
import { renderTextChildren } from '../../../platform/text-children';
import { webData } from '../../../platform/web-data';
import { useUiTheme } from '../../../provider/use-ui-theme.native';

/** The finest a browser lays out: a width cut to it never rounds up and pushes a full row's last card down. */
const STEPS_PER_PX = 64;

/** What a device may add to a row by rounding each card to its own pixels. */
const deviceSlack = (): number => (Platform.OS === 'web' ? 0 : 1 / PixelRatio.get());

interface Columns {
  min: number;
  max: number;
  gap: number;
}

/** As wide as one of as many columns as fit, `max` at most. All of it until the width is known. */
function columnWidth(available: number | null, { min, max, gap }: Columns): ViewStyle['width'] {
  if (available === null) return '100%';
  const count = Math.max(1, Math.min(max, Math.floor((available + gap) / (min + gap))));
  if (count === 1) return '100%';
  const width = (available - deviceSlack() - (count - 1) * gap) / count;
  return Math.floor(width * STEPS_PER_PX) / STEPS_PER_PX;
}

/** The grid's own width: read in the commit that draws it, so the first frame has its columns, then from `onLayout`. */
function useOwnWidth() {
  const ref = React.useRef<View>(null);
  const [width, setWidth] = React.useState<number | null>(null);
  // Only to draw the cells again: something new in one, drawn by itself, shows as another height.
  const [, setHeight] = React.useState(0);
  const take = React.useCallback((reported: number): void => {
    // A box that is hidden has no width, and keeps the columns it had.
    const next = laidOutSize(ref.current)?.width || reported;
    if (next) setWidth(next);
  }, []);
  React.useLayoutEffect(() => take(0), [take]);
  const onLayout = React.useCallback((event: LayoutChangeEvent) => {
    take(event.nativeEvent.layout.width);
    setHeight(event.nativeEvent.layout.height);
  }, [take]);
  return { width, measured: { ref, onLayout } };
}

/**
 * The native `SettingGrid`: one, two or three columns by the width it is GIVEN.
 * The web's contract is on `SettingGrid.tsx`. A row that wraps stands in for the
 * CSS grid: each line is as tall as its tallest card, and the others fill it.
 */
export const SettingGrid = React.forwardRef<View, SettingGridProps>(function SettingGrid(props, ref) {
  const {
    children,
    minColumnWidth = SETTING_CARD.gridMinColumnWidth,
    maxColumns = 3,
    gap: gapUnits = SETTING_GRID_GAP_UNITS,
    'aria-label': label,
    style,
  } = props;
  const theme = useUiTheme();
  const { width, measured } = useOwnWidth();
  const gap = theme.spacing(gapUnits);
  const column = columnWidth(width, { min: minColumnWidth * theme.density.factor, max: maxColumns, gap });
  const testId = resolveTestId(props);
  // A grid in another one is an item of it, as a card is.
  const place = useGridPlace(ref, { style, fill: false });

  return (
    <GridCellContext.Provider value={place.inside}>
      <View ref={place.ref} role={label ? 'region' : undefined} aria-label={label} testID={testId} style={[{ minWidth: 0 }, place.look]}>
        <View
          {...measured}
          {...webData({ maxColumns: String(maxColumns) })}
          testID={partTestId(testId, 'grid')}
          style={{ flexDirection: 'row', flexWrap: 'wrap', gap }}
        >
          {flatChildren(children).map(({ key, child }) => (
            <GridCell key={key} width={column} row={width ?? undefined} style={{ gap }} fills openWidth="100%" opensHolder>
              {renderTextChildren(child, bodyTextLook(theme))}
            </GridCell>
          ))}
        </View>
      </View>
    </GridCellContext.Provider>
  );
});

SettingGrid.displayName = 'SettingGrid';
(SettingGrid as InlineLevel).inlineLevel = false;
