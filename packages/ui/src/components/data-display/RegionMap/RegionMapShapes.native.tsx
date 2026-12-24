import * as React from 'react';
import { Text, useWindowDimensions, View } from 'react-native';
import { Circle, G, Line } from 'react-native-svg';

import type { PlaneBox, PlanePoint, Projection } from './RegionMap.helpers';
import { REGION_MAP_METRICS as M } from './RegionMap.metrics';
import type { RegionModel } from './RegionMap.model';
import { scaleMetres, type Moving } from './RegionMap.pin';
import type { RegionMapDot, RegionMapGhost } from './RegionMap.types';
import { webData } from '../../../platform/web-data';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { alpha } from '../../../tokens/color';
import { tintOf } from '../../../tokens/declared-role';
import type { UiTheme } from '../../../tokens/theme';

const FIXED_STROKE = { vectorEffect: 'non-scaling-stroke' } as const;

interface LayerProps {
  projection: Projection;
  view: PlaneBox;
  testId: string;
  theme: UiTheme;
}

/** The circles, round the pin when there is one, then the ghost and the dots. */
export function PinShapes({
  model: { projection, view, radii },
  moving,
  testId,
  theme,
}: {
  model: Pick<RegionModel, 'radii'> & Pick<LayerProps, 'projection' | 'view'>;
  moving: Moving | undefined;
  testId: string;
  theme: UiTheme;
}): React.JSX.Element {
  const pinAt = moving?.pin ? projection.project([moving.pin.at.latitude, moving.pin.at.longitude]) : null;
  const layer = { projection, view, testId, theme };
  return (
    <>
      <Circles at={pinAt} radii={radii} theme={theme} />
      {pinAt && moving?.ghost ? <Ghost {...layer} ghost={moving.ghost} pinAt={pinAt} /> : null}
      {moving?.dots ? <Dots {...layer} dots={moving.dots} /> : null}
    </>
  );
}

/** Round the pin: solid in the primary colour, faintly filled. Round the centre: dashed. */
function Circles({ at, radii, theme: { palette } }: { at: PlanePoint | null; radii: readonly number[]; theme: UiTheme }): React.JSX.Element {
  const look = at
    ? { stroke: palette.primary.main, strokeWidth: M.pinCircle.stroke, fill: alpha(tintOf(palette.primary), M.pinCircle.fillAlpha) }
    : { stroke: palette.info.main, strokeWidth: M.circle.stroke, fill: 'none', strokeDasharray: M.circle.dash };
  return (
    <>
      {radii.map((radius) => (
        <Circle key={radius} cx={at?.x ?? 0} cy={at?.y ?? 0} r={radius} {...FIXED_STROKE} {...look} />
      ))}
    </>
  );
}

/** Where the circles stood: a dashed ring and dot, and a dashed line from it to the pin. */
function Ghost({ ghost, pinAt, projection, view, testId, theme: { palette } }: LayerProps & { ghost: RegionMapGhost; pinAt: PlanePoint }): React.JSX.Element {
  const { x, y } = projection.project([ghost.at.latitude, ghost.at.longitude]);
  const line = { ...FIXED_STROKE, stroke: palette.text.secondary, strokeWidth: M.ghost.stroke, fill: 'none' };
  return (
    <G testID={`${testId}-ghost`}>
      <Circle cx={x} cy={y} r={ghost.radiusMetres} {...line} strokeDasharray={M.ghost.ringDash} />
      <Line x1={x} y1={y} x2={pinAt.x} y2={pinAt.y} {...line} strokeDasharray={M.ghost.lineDash} />
      <Circle
        cx={x}
        cy={y}
        r={view.spanX * M.ghost.dotShare}
        {...line}
        strokeWidth={M.ghost.dotStroke}
        strokeDasharray={M.ghost.dotDash}
        fill={alpha(palette.background.paper, M.ghost.dotAlpha)}
      />
    </G>
  );
}

/** The dots: filled with the ink, or hollow (paper with an ink ring). */
function Dots({ dots, projection, view, testId, theme: { palette } }: LayerProps & { dots: readonly RegionMapDot[] }): React.JSX.Element {
  return (
    <G testID={`${testId}-dots`}>
      {dots.map((dot) => {
        const { x, y } = projection.project([dot.at.latitude, dot.at.longitude]);
        return (
          <Circle
            key={dot.id}
            cx={x}
            cy={y}
            r={view.spanX * M.dot.share}
            fill={dot.filled ? palette.text.primary : palette.background.paper}
            stroke={palette.text.primary}
            strokeWidth={M.dot.stroke}
            {...FIXED_STROKE}
            {...webData({ filled: String(dot.filled) })}
          />
        );
      })}
    </G>
  );
}

/** A scale bar, bottom-left: its share of the square is its metres' share of the view. */
export function ScaleBar({ view, words, testId }: { view: PlaneBox; words: (metres: number) => string; testId: string }): React.JSX.Element {
  const { fontScale } = useWindowDimensions();
  const { typography, palette } = useUiTheme();
  const metres = scaleMetres(view);
  const { inset, fontSize, bar, border } = M.scale;
  return (
    <View
      aria-hidden
      testID={`${testId}-scale`}
      style={{ position: 'absolute', pointerEvents: 'none', left: 0, right: 0, bottom: inset * fontScale }}
    >
      <Text style={{ marginLeft: inset * fontScale, fontFamily: typography.fontFamily, fontSize, lineHeight: fontSize * 1.5, color: palette.text.secondary }}>{words(metres)}</Text>
      <View
        testID={`${testId}-scale-bar`}
        style={{
          marginLeft: inset * fontScale,
          width: `${(metres / view.spanX) * 100}%`,
          height: bar * fontScale,
          borderColor: palette.text.secondary,
          borderWidth: border * fontScale,
          borderTopWidth: 0,
        }}
      />
    </View>
  );
}
