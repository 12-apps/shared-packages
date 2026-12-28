import * as React from 'react';
import { Text, useWindowDimensions, View } from 'react-native';

import type { DrawnRegion } from './RegionMap.helpers';
import { placeLabels, type mapLabels, type PlacedLabel } from './RegionMap.labels';
import { REGION_MAP_METRICS } from './RegionMap.metrics';
import { sameSize, sizeOf, type BoxSize } from './RegionMap.size.native';
import { webData } from '../../../platform/web-data';
import { useUiTheme } from '../../../provider/use-ui-theme.native';

const M = REGION_MAP_METRICS.label;

/**
 * The names over the drawing, in the order they claim their place: each is
 * pulled inside the square by its own size, and one that would cover a name
 * already there is hidden. Read before the first frame, so no name is seen to
 * move. Decorative: a screen reader has every name in the list.
 */
export function RegionMapLabels({
  labelled,
  stage,
  testId,
}: {
  labelled: ReturnType<typeof mapLabels>;
  stage: BoxSize | null;
  testId: string;
}): React.JSX.Element {
  const { fontScale } = useWindowDimensions();
  const [sizes, setSizes] = React.useState<ReadonlyMap<string, BoxSize>>(new Map());
  const onSize = React.useCallback((id: string, size: BoxSize): void => {
    setSizes((known) => (sameSize(size, known.get(id)) ? known : new Map(known).set(id, size)));
  }, []);
  const measured = labelled.flatMap(({ area, at }) => {
    const size = sizes.get(area.id);
    return size ? [{ id: area.id, ...at, spanX: size.width, spanY: size.height }] : [];
  });
  const places = stage ? placeLabels(measured, { spanX: stage.width, spanY: stage.height }, M.gap * fontScale) : [];
  const placeOf = new Map(places.map((place, index) => [measured[index]!.id, place]));
  return (
    <>
      {labelled.map(({ area, at }) => (
        <AreaLabel key={area.id} area={area} at={at} place={placeOf.get(area.id)} stage={stage} onSize={onSize} testId={testId} />
      ))}
    </>
  );
}

/** One name, centred on its point: a box as wide as the square, half of it either side. */
function AreaLabel({
  area,
  at,
  place,
  stage,
  onSize,
  testId,
}: {
  area: DrawnRegion;
  at: { fractionX: number; fractionY: number };
  place: PlacedLabel | undefined;
  stage: BoxSize | null;
  onSize: (id: string, size: BoxSize) => void;
  testId: string;
}): React.JSX.Element {
  const theme = useUiTheme();
  const ref = React.useRef<Text>(null);
  React.useLayoutEffect(() => {
    const size = sizeOf(ref.current);
    if (size) onSize(area.id, size);
  });
  const x = place && stage ? place.x / stage.width : at.fractionX;
  const y = place && stage ? place.y / stage.height : at.fractionY;
  return (
    <View
      aria-hidden
      style={{
        position: 'absolute',
        pointerEvents: 'none',
        width: '100%',
        left: `${x * 100 - 50}%`,
        top: `${y * 100}%`,
        alignItems: 'center',
        transform: [{ translateY: '-50%' }],
        opacity: place?.visible ? 1 : 0,
      }}
    >
      <Text
        ref={ref}
        onLayout={({ nativeEvent: { layout } }) => onSize(area.id, { width: layout.width, height: layout.height })}
        testID={`${testId}-label-${area.id}`}
        {...webData({ hidden: String(!place?.visible) })}
        style={{
          maxWidth: `${M.maxShare * 100}%`,
          fontFamily: theme.typography.fontFamily,
          fontSize: M.fontSize,
          lineHeight: M.fontSize * M.lineHeight,
          fontWeight: '700',
          textAlign: 'center',
          color: theme.palette.text.primary,
          textShadowColor: theme.palette.background.paper,
          textShadowOffset: { width: 0, height: 0 },
          textShadowRadius: M.halo,
        }}
      >
        {area.name}
      </Text>
    </View>
  );
}
