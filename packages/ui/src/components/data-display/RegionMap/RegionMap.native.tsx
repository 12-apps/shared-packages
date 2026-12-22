import * as React from 'react';
import { View } from 'react-native';

import { useRegionModel, type RegionModel } from './RegionMap.model';
import { squareOf } from './RegionMap.size.native';
import type { RegionMapProps } from './RegionMap.types.native';
import { RegionMapDrawing } from './RegionMapDrawing.native';
import { RegionMapLegend } from './RegionMapLegend.native';
import { RegionMapList } from './RegionMapList.native';
import type { InlineLevel } from '../../../platform/inline-level';
import { resolveTestId } from '../../../platform/test-id';

/** One empty list, so the default does not change identity per render. */
const NO_IDS: readonly string[] = [];

type DrawnProps = Pick<
  RegionMapProps,
  'center' | 'pin' | 'ghost' | 'dots' | 'labelMode' | 'overlay' | 'onToggle' | 'highlightedIds' | 'copy' | 'maxHeight'
>;

/** The drawing and its legend; nothing without a point to centre on. */
function MapAndLegend({
  model,
  center,
  pin,
  ghost,
  dots,
  highlightedIds = NO_IDS,
  copy,
  testId,
  ...drawing
}: DrawnProps & { model: RegionModel; testId: string }): React.JSX.Element | null {
  const { view, projection } = model;
  if (!view || !projection) return null;
  return (
    <>
      <RegionMapDrawing
        {...drawing}
        model={{ ...model, view, projection }}
        moving={center === null ? undefined : { center, pin, ghost, dots, copy }}
        highlightedIds={highlightedIds}
        label={copy.mapLabel}
        testId={testId}
      />
      <RegionMapLegend copy={copy} outermostMetres={model.outermostMetres} showCenter={center !== null} testId={testId} />
    </>
  );
}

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
  circles,
  reach,
  viewport,
  listMode = 'collapsed',
  listSort = 'given',
  style,
  ...props
}: RegionMapProps): React.JSX.Element | null {
  const { regions, center, copy, onToggle } = props;
  const testId = resolveTestId(props) ?? 'region-map';
  const model = useRegionModel({ regions, center, circles, reach, viewport: viewport && squareOf(viewport) });
  if (model.view === null && regions.length === 0) return null;
  return (
    <View testID={testId} style={style}>
      <MapAndLegend
        model={model}
        center={center}
        pin={props.pin}
        ghost={props.ghost}
        dots={props.dots}
        labelMode={props.labelMode}
        overlay={props.overlay}
        onToggle={onToggle}
        highlightedIds={props.highlightedIds}
        copy={copy}
        maxHeight={props.maxHeight}
        testId={testId}
      />
      {listMode === 'none' ? null : (
        <RegionMapList regions={regions} copy={copy} mode={listMode} sort={listSort} onToggle={onToggle} testId={testId} />
      )}
    </View>
  );
}

(RegionMap as InlineLevel).inlineLevel = false;
