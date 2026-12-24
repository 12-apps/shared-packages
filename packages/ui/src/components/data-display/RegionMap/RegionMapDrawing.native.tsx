import * as React from 'react';
import { StyleSheet, useWindowDimensions, View, type LayoutChangeEvent } from 'react-native';
import Svg, { Circle, Defs, G, Path, Pattern, Rect } from 'react-native-svg';

import type { DrawnRegion, PlaneBox, Projection } from './RegionMap.helpers';
import { mapLabels } from './RegionMap.labels';
import { REGION_MAP_METRICS as M } from './RegionMap.metrics';
import { regionNear, type RegionModel } from './RegionMap.model';
import type { Moving } from './RegionMap.pin';
import { capOf, sameSize, sizeOf, type BoxSize } from './RegionMap.size.native';
import { useMapTap } from './RegionMap.tap.native';
import type { RegionMapProps } from './RegionMap.types.native';
import { RegionMapLabels } from './RegionMapLabels.native';
import { PinMarker } from './RegionMapPin.native';
import { PinShapes, ScaleBar } from './RegionMapShapes.native';
import { OnPageTheme, usePageTheme } from '../../../provider/PageTheme.native';
import { alpha } from '../../../tokens/color';
import { tintOf } from '../../../tokens/declared-role';
import type { UiTheme } from '../../../tokens/theme';

export interface RegionMapDrawingProps extends Pick<RegionMapProps, 'overlay' | 'labelMode' | 'maxHeight' | 'onToggle'> {
  model: RegionModel & { view: PlaneBox; projection: Projection };
  /** The centre and what is drawn with it, or nothing on a map with no centre. */
  moving: Moving | undefined;
  highlightedIds: readonly string[];
  label: string;
  testId: string;
}

/**
 * The drawing: a square of vectors with the names, the scale and the pin laid
 * over it, each at its share of the square. Strokes and dashes are dp whatever
 * the zoom, and `maxHeight` caps the square on a wide screen.
 */
export function RegionMapDrawing(props: RegionMapDrawingProps): React.JSX.Element {
  const { model, moving, highlightedIds, maxHeight, label, onToggle, testId } = props;
  const { view, drawn, projection } = model;
  const theme = usePageTheme();
  const { stage, stageProps } = useStage();
  const wanted = new Set(highlightedIds);
  const tap = useMapTap(
    onToggle &&
      ((at) => {
        const id = regionNear(drawn, { x: view.minX + at.x * view.spanX, y: view.minY + at.y * view.spanY }, view);
        if (id !== null) onToggle(id);
      }),
    stage,
  );
  return (
    <View
      testID={`${testId}-canvas`}
      style={{
        width: '100%',
        maxWidth: capOf(maxHeight, useWindowDimensions()),
        aspectRatio: 1,
        borderWidth: 1,
        borderColor: theme.palette.divider,
        borderRadius: theme.radius.md,
        overflow: 'hidden',
        backgroundColor: theme.palette.background.paper,
      }}
    >
      <View {...stageProps} style={StyleSheet.absoluteFill}>
        <View accessible role="img" aria-label={label} testID={`${testId}-drawing`} style={StyleSheet.absoluteFill} {...tap}>
          <View style={[StyleSheet.absoluteFill, { pointerEvents: 'none' }]}>
            <Shapes {...props} theme={theme} highlighted={drawn.filter(({ id }) => wanted.has(id))} />
          </View>
        </View>
        <OnPageTheme>
          <RegionMapLabels labelled={mapLabels(drawn, wanted, view, props.labelMode)} stage={stage} testId={testId} />
          {moving?.copy.scale ? <ScaleBar view={view} words={moving.copy.scale} testId={testId} /> : null}
          {moving?.pin ? (
            <PinMarker pin={moving.pin} center={moving.center} projection={projection} view={view} stage={stage} testId={testId} />
          ) : null}
        </OnPageTheme>
      </View>
    </View>
  );
}

/** The square inside the border: its size, read as it mounts and again as it changes. */
function useStage(): { stage: BoxSize | null; stageProps: { ref: React.RefObject<View | null>; onLayout: (event: LayoutChangeEvent) => void } } {
  const ref = React.useRef<View>(null);
  const [stage, setStage] = React.useState<BoxSize | null>(null);
  const settle = (next: BoxSize | null): void => {
    if (next && !sameSize(next, stage)) setStage(next);
  };
  React.useLayoutEffect(() => settle(sizeOf(ref.current)));
  return { stage, stageProps: { ref, onLayout: ({ nativeEvent: { layout } }) => settle({ width: layout.width, height: layout.height }) } };
}

/** What is drawn in projected metres, from the bottom up. */
function Shapes({
  model,
  moving,
  overlay,
  highlighted,
  testId,
  theme,
}: RegionMapDrawingProps & { highlighted: readonly DrawnRegion[]; theme: UiTheme }): React.JSX.Element {
  const { view, drawn, projection } = model;
  const { palette } = theme;
  const hatchId = `hatch${React.useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  return (
    <Svg width="100%" height="100%" viewBox={`${view.minX} ${view.minY} ${view.spanX} ${view.spanY}`}>
      <Hatch id={hatchId} pitch={view.spanX * M.hatch.pitchShare} theme={theme} />
      {drawn.map((area) => (
        <AreaPath
          key={area.id}
          d={area.geometry.path}
          fill={area.outside ? palette.background.paper : palette.action.hover}
          stroke={palette.divider}
          strokeWidth={M.area.stroke}
          testID={`${testId}-area-${area.id}`}
        />
      ))}
      {drawn
        .filter((area) => area.excluded)
        .map((area) => (
          <AreaPath
            key={area.id}
            d={area.geometry.path}
            fill={`url(#${hatchId})`}
            stroke={palette.text.secondary}
            strokeWidth={M.excluded.stroke}
            testID={`${testId}-excluded-${area.id}`}
          />
        ))}
      {overlay ? <G testID={`${testId}-overlay`}>{overlay({ view, projection })}</G> : null}
      <PinShapes model={model} moving={moving} testId={testId} theme={theme} />
      {highlighted.map((area) => (
        <AreaPath
          key={area.id}
          d={area.geometry.path}
          fill={alpha(tintOf(palette.primary), M.highlight.fillAlpha)}
          stroke={palette.primary.main}
          strokeWidth={M.highlight.stroke}
          testID={`${testId}-highlight-${area.id}`}
        />
      ))}
      {moving && !moving.pin ? (
        <Circle
          cx={0}
          cy={0}
          r={view.spanX * M.center.share}
          fill={palette.primary.main}
          stroke={palette.background.paper}
          strokeWidth={M.center.stroke}
          vectorEffect="non-scaling-stroke"
          testID={`${testId}-center`}
        />
      ) : null}
    </Svg>
  );
}

/** One area. Memoised, so a tap draws again only the areas it changed. */
const AreaPath = React.memo(function AreaPath(props: {
  d: string;
  fill: string;
  stroke: string;
  strokeWidth: number;
  testID: string;
}): React.JSX.Element {
  return <Path {...props} fillRule="evenodd" vectorEffect="non-scaling-stroke" />;
});

/** The hatch's tile, in units of its own: Android draws a tile at its size in px, so it is a small one, scaled. */
const TILE = 8;

/** The hatch an excluded area is filled with: lines, not a colour. */
function Hatch({ id, pitch, theme }: { id: string; pitch: number; theme: UiTheme }): React.JSX.Element {
  return (
    <Defs>
      <Pattern id={id} width={TILE} height={TILE} patternUnits="userSpaceOnUse" patternTransform={`rotate(45) scale(${pitch / TILE})`}>
        <Rect width={TILE} height={TILE} fill={alpha(theme.palette.text.primary, M.hatch.groundAlpha)} />
        <Rect width={TILE * M.hatch.lineShare} height={TILE} fill={theme.palette.text.secondary} />
      </Pattern>
    </Defs>
  );
}
