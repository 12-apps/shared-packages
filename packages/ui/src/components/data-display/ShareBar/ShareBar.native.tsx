import * as React from 'react';
import { Text, useWindowDimensions, View, type TextStyle } from 'react-native';

import { shareBarFill } from './share-bar-colors';
import { fitsInline, segmentWidth, shareBarParts, type ShareBarPart } from './share-bar-model';
import { SHARE_BAR_TEST_ID, wholePercent } from './ShareBar.base';
import { SHARE_BAR_METRICS as M } from './ShareBar.metrics';
import type { ShareBarProps } from './ShareBar.types.native';
import { resolveTestId } from '../../../platform/test-id';
import { webData } from '../../../platform/web-data';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { inkOnData } from '../../../tokens/ink-among';
import { MUI_FONT_WEIGHT_MEDIUM, muiTypeStyle } from '../../../tokens/mui-type';
import { statedWord } from '../../../tokens/words-on-fill';
import { useMeasure } from '../../layout/WidthQuery/useMeasure.native';
import type { InlineLevel } from '../../../platform/inline-level';

const TABULAR: TextStyle = { fontVariant: ['tabular-nums'] };

/** One part inside the bar, as wide as its share, with its percent where it fits (`text`). */
function Segment({
  part,
  color,
  text,
  testId,
}: {
  part: ShareBarPart;
  color: string;
  text: string | null;
  testId: string;
}): React.JSX.Element {
  const theme = useUiTheme();
  return (
    <View
      testID={testId}
      style={{
        flexGrow: part.share,
        flexBasis: 0,
        backgroundColor: color,
        alignItems: 'center',
        justifyContent: 'center',
        overflow: 'hidden',
      }}
      {...webData({ share: part.share.toFixed(4) })}
    >
      {text === null ? null : (
        <Text
          numberOfLines={1}
          ellipsizeMode="clip"
          style={[
            TABULAR,
            {
              fontFamily: theme.typography.fontFamily,
              fontSize: M.fontSize,
              fontWeight: `${MUI_FONT_WEIGHT_MEDIUM}`,
              color: inkOnData(theme, color, []),
            },
          ]}
          {...webData({ shareInline: '' })}
        >
          {text}
        </Text>
      )}
    </View>
  );
}

/**
 * One part as a row: swatch, name, percent, figure. A name too long for the row
 * wraps, and then the percent and the figure go under it, each kept whole.
 */
function ShareBarRow({
  part,
  color,
  percent,
  figure,
  scale,
  testId,
}: {
  part: ShareBarPart;
  color: string;
  percent: string;
  figure: string | null;
  scale: number;
  testId: string;
}): React.JSX.Element {
  const theme = useUiTheme();
  const body = muiTypeStyle(theme, 'body2');
  const quiet: TextStyle = { ...body, color: statedWord(theme, theme.palette.text.secondary), maxWidth: '100%' };
  return (
    <View
      // One stop for a screen reader: "Pix, 45%, R$ 4.500".
      accessible
      role="listitem"
      testID={testId}
      style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing(0.75), maxWidth: '100%' }}
    >
      <View
        aria-hidden
        style={{
          width: M.swatch * scale,
          height: M.swatch * scale,
          borderRadius: M.swatchRadius * scale,
          backgroundColor: color,
        }}
      />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: theme.spacing(0.75), flexShrink: 1 }}>
        <Text style={quiet}>{part.label}</Text>
        <Text style={[body, TABULAR, { color: statedWord(theme, theme.palette.text.primary), fontWeight: '600', maxWidth: '100%' }]}>
          {percent}
        </Text>
        {figure === null ? null : <Text style={[quiet, TABULAR]}>{figure}</Text>}
      </View>
    </View>
  );
}

/**
 * The native `ShareBar`: the web's 100% bar and its list. The bar measures
 * itself with `onLayout`, so its percents appear once its width is known, and
 * it is hidden from a screen reader: the list says every part in its order.
 */
export function ShareBar({
  segments,
  label,
  formatPercent = wholePercent,
  formatValue,
  height = M.height,
  inlinePercent = true,
  ...testIdProps
}: ShareBarProps): React.JSX.Element {
  const theme = useUiTheme();
  // The reader's text size takes `rem`'s place: the bar grows with its percents.
  const { fontScale } = useWindowDimensions();
  const { measureProps, width } = useMeasure();
  const testId = resolveTestId(testIdProps) ?? SHARE_BAR_TEST_ID;
  const parts = shareBarParts(segments);
  const gap = M.gap * fontScale;
  const inlineText = (part: ShareBarPart): string | null => {
    if (!inlinePercent || width === null) return null;
    const text = formatPercent(part.percent);
    const room = segmentWidth(width, parts, part, gap);
    return fitsInline(room, text, M.fontSize * fontScale, M.padding * fontScale) ? text : null;
  };
  return (
    <View testID={testId}>
      <View
        {...measureProps}
        aria-hidden
        testID={`${testId}-bar`}
        style={{
          flexDirection: 'row',
          gap,
          height: height * fontScale,
          borderRadius: M.radius * fontScale,
          overflow: 'hidden',
          backgroundColor: theme.palette.action.disabledBackground,
        }}
      >
        {parts.map((part, index) =>
          part.share > 0 ? (
            <Segment
              key={part.key}
              part={part}
              color={shareBarFill(theme, segments, index)}
              text={inlineText(part)}
              testId={`${testId}-segment-${part.key}`}
            />
          ) : null,
        )}
      </View>
      <View
        role="list"
        aria-label={label}
        testID={`${testId}-list`}
        style={{
          flexDirection: 'row',
          flexWrap: 'wrap',
          columnGap: theme.spacing(2),
          rowGap: theme.spacing(0.5),
          marginTop: theme.spacing(1),
        }}
      >
        {parts.map((part, index) => (
          <ShareBarRow
            key={part.key}
            part={part}
            color={shareBarFill(theme, segments, index)}
            percent={formatPercent(part.percent)}
            figure={formatValue ? formatValue(part.value) : null}
            scale={fontScale}
            testId={`${testId}-item-${part.key}`}
          />
        ))}
      </View>
    </View>
  );
}

(ShareBar as InlineLevel).inlineLevel = false;
