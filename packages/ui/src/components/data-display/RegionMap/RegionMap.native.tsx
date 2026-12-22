import * as React from 'react';
import { View } from 'react-native';

import { useRegionModel } from './RegionMap.model';
import { squareOf } from './RegionMap.size.native';
import type { RegionMapProps } from './RegionMap.types.native';
import { RegionMapDrawing } from './RegionMapDrawing.native';
import { RegionMapLegend } from './RegionMapLegend.native';
import { RegionMapList } from './RegionMapList.native';
import { resolveTestId } from '../../../platform/test-id';

/** One empty list, so the default does not change identity per render. */
const NO_IDS: readonly string[] = [];

/**
 * The native `RegionMap`: the web's drawing on `react-native-svg`, from the same
 * projection, view, paint order and label ranking.
 *
 * A tap is always a finger's: the smallest area within a few pixels. The list
 * beneath is the way in for a screen reader, as on the web. The pin is dragged
 * with one finger and moved by a screen reader's actions, one per arrow key;
 * every other touch leaves the page free to scroll.
 */
export function RegionMap({
  regions,
  center,
  circles,
  pin,
  ghost,
  dots,
  reach,
  viewport,
  labelMode,
  overlay,
  onToggle,
  highlightedIds = NO_IDS,
  copy,
  listMode = 'collapsed',
  listSort = 'given',
  maxHeight,
  style,
  ...testIdProps
}: RegionMapProps): React.JSX.Element | null {
  const testId = resolveTestId(testIdProps) ?? 'region-map';
  const model = useRegionModel({ regions, center, circles, reach, viewport: viewport && squareOf(viewport) });
  const { view, projection } = model;
  if (view === null && regions.length === 0) return null;
  return (
    <View testID={testId} style={style}>
      {view && projection ? (
        <>
          <RegionMapDrawing
            model={{ ...model, view, projection }}
            overlay={overlay}
            labelMode={labelMode}
            moving={center === null ? undefined : { center, pin, ghost, dots, copy }}
            highlightedIds={highlightedIds}
            maxHeight={maxHeight}
            label={copy.mapLabel}
            onToggle={onToggle}
            testId={testId}
          />
          <RegionMapLegend copy={copy} outermostMetres={model.outermostMetres} showCenter={center !== null} testId={testId} />
        </>
      ) : null}
      {listMode === 'none' ? null : (
        <RegionMapList regions={regions} copy={copy} mode={listMode} sort={listSort} onToggle={onToggle} testId={testId} />
      )}
    </View>
  );
}
