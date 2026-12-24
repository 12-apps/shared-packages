import * as React from 'react';
import { Text, useWindowDimensions, View, type TextStyle } from 'react-native';

import { deltaAriaLabel, deltaTone, deltaToneColor } from './stat-card-delta';
import { STAT_CARD_METRICS as M } from './StatCard.metrics';
import type { StatCardDelta, StatCardDeltaDirection, StatCardProps } from './StatCard.types.native';
import { Icon } from '../../../icons/Icon.native';
import { resolveTestId } from '../../../platform/test-id';
import { renderTextChildren } from '../../../platform/text-children';
import { webData } from '../../../platform/web-data';
import { OnPageTheme, usePageTheme } from '../../../provider/PageTheme.native';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { MUI_FONT_WEIGHT_MEDIUM, muiTypeStyle } from '../../../tokens/mui-type';
import type { UiTheme } from '../../../tokens/theme';
import { Skeleton } from '../../layout/Skeleton/Skeleton.native';
import type { InlineLevel } from '../../../platform/inline-level';

/** The arrow each direction draws (decorative: the text carries the meaning). */
const DIRECTION_ICON = {
  up: 'ArrowUpward',
  down: 'ArrowDownward',
  neutral: 'Remove',
} as const satisfies Record<StatCardDeltaDirection, string>;

const captionStyle = (theme: UiTheme): TextStyle => ({
  ...muiTypeStyle(theme, 'caption'),
  color: theme.palette.text.secondary,
  // Text beside something in a row gives way and wraps, as a flex item does on the web.
  flexShrink: 1,
});

/** The delta row: a decorative arrow plus the pre-formatted change and context. */
function DeltaRow({ delta, testId }: { delta: StatCardDelta; testId: string }): React.JSX.Element {
  const theme = useUiTheme();
  const { fontScale } = useWindowDimensions();
  const tone = deltaTone(delta);
  const color = deltaToneColor(tone, theme);
  return (
    <View
      testID={testId}
      {...webData({ direction: delta.direction, tone })}
      style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: theme.spacing(M.gap) }}
    >
      <Icon name={DIRECTION_ICON[delta.direction]} size={M.arrow * fontScale} color={color} />
      <Text
        aria-label={deltaAriaLabel(delta)}
        style={[
          muiTypeStyle(theme, 'body2'),
          { fontWeight: `${MUI_FONT_WEIGHT_MEDIUM}`, color, flexShrink: 1 },
        ]}
      >
        {delta.value}
      </Text>
      {delta.label ? <Text style={captionStyle(theme)}>{delta.label}</Text> : null}
    </View>
  );
}

/** The figure itself: text wraps whole, anything else is drawn as given. */
function Value({ value, testId }: { value: React.ReactNode; testId: string }): React.JSX.Element {
  const theme = useUiTheme();
  const style = { ...muiTypeStyle(theme, 'h6'), color: theme.palette.text.primary };
  return <View testID={testId}>{renderTextChildren(value, style)}</View>;
}

/** A skeleton as tall as the reader's type draws the line it stands for. */
function LineSkeleton({ height, width, testId }: { height: number; width: string; testId: string }): React.JSX.Element {
  const { fontScale } = useWindowDimensions();
  return (
    <Skeleton
      variant="rectangular"
      height={height * fontScale}
      width={width}
      borderRadius={M.skeletonRadius}
      testID={testId}
    />
  );
}

/** The value and the delta, or their skeletons while the tile is loading. */
function Figures({
  value,
  delta,
  loading,
  testId,
}: Pick<StatCardProps, 'value' | 'delta'> & { loading: boolean; testId: string }): React.JSX.Element {
  if (!loading) {
    return (
      <>
        <Value value={value} testId={`${testId}-value`} />
        {delta ? <DeltaRow delta={delta} testId={`${testId}-delta`} /> : null}
      </>
    );
  }
  return (
    <>
      <LineSkeleton height={M.valueSkeletonHeight} width={M.valueSkeletonWidth} testId={`${testId}-value-skeleton`} />
      {delta ? (
        <LineSkeleton height={M.deltaSkeletonHeight} width={M.deltaSkeletonWidth} testId={`${testId}-delta-skeleton`} />
      ) : null}
    </>
  );
}

/**
 * The native `StatCard`: one labelled figure with an optional delta, leading
 * icon, hint line and loading state, drawn to the web tile's numbers.
 */
export const StatCard: React.FC<StatCardProps> = React.memo(
  ({ label, value, delta, icon, hint, loading = false, ...testIdProps }) => {
    const theme = usePageTheme();
    const labelId = React.useId();
    const testId = resolveTestId(testIdProps) || 'stat-card';
    const busy = loading || undefined;
    return (
      <View
        role="group"
        aria-labelledby={labelId}
        aria-busy={busy}
        testID={testId}
        style={{
          gap: theme.spacing(M.gap),
          padding: theme.spacing(M.padding),
          borderRadius: theme.radius.md,
          borderWidth: 1,
          borderColor: theme.palette.divider,
          backgroundColor: theme.palette.background.paper,
          minWidth: 0,
        }}
      >
        <OnPageTheme>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing(M.labelGap) }}>
            {icon ? (
              <View aria-hidden testID={`${testId}-icon`}>
                {renderTextChildren(icon, captionStyle(theme))}
              </View>
            ) : null}
            {/* A device never lands on the group, only on its texts: the label is what says "busy" there. */}
            <Text nativeID={labelId} aria-busy={busy} testID={`${testId}-label`} style={captionStyle(theme)}>
              {label}
            </Text>
          </View>
          <Figures value={value} delta={delta} loading={loading} testId={testId} />
          {hint ? (
            <Text testID={`${testId}-hint`} style={captionStyle(theme)}>
              {hint}
            </Text>
          ) : null}
        </OnPageTheme>
      </View>
    );
  },
);

StatCard.displayName = 'StatCard';
(StatCard as InlineLevel).inlineLevel = false;

export default StatCard;
