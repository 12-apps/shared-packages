import * as React from 'react';
import { StyleSheet, Text as RNText, View, type LayoutChangeEvent, type TextStyle, type ViewStyle } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

import {
  AUTHOR_FONT_SIZE,
  AUTHOR_FONT_WEIGHT,
  AUTHOR_OPACITY,
  BLOCKQUOTE_FONT_SIZE,
  BLOCKQUOTE_LINE_HEIGHT,
  BLOCKQUOTE_MARGIN_Y_EM,
  BORDERED_BORDER_ALPHA,
  BORDERED_BORDER_WIDTH,
  BORDERED_RING_OUTSET,
  BORDERED_RING_WIDTH,
  BORDERED_WASH_ALPHA,
  CARD_RADIUS_MULTIPLE,
  CITATION_BORDER_ALPHA,
  CITATION_CANVAS_ALPHA_LIGHT,
  CITATION_ELEVATION_DARK,
  CITATION_LINE_HEIGHT,
  CITATION_PAPER_ALPHA_DARK,
  DEFAULT_RULE_WIDTH,
  DEFAULT_WASH_ALPHA,
  QUOTE_MARK_OPACITY,
  QUOTE_MARK_SIZE,
  SOURCE_FONT_SIZE,
} from './Blockquote.metrics';
import type { BlockquoteProps, BlockquoteVariant } from './Blockquote.types.native';
import FormatQuote from '../../../icons/glyphs/FormatQuote';
import { Icon } from '../../../icons/Icon.native';
import { webRole } from '../../../platform/aria';
import type { InlineLevel } from '../../../platform/inline-level';
import { resolveTestId, withoutTestIdProps } from '../../../platform/test-id';
import { renderTextChildren } from '../../../platform/text-children';
import { OnPageTheme } from '../../../provider/PageTheme.native';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { alpha } from '../../../tokens/color';
import { type DeclaredRole, tintOf } from '../../../tokens/declared-role';
import { ELEVATION_SHADOWS } from '../../../tokens/ink.core';
import { neutralStep, neutralTones } from '../../../tokens/neutral-tones';
import { roleRun } from '../../../tokens/role-run';
import type { UiTheme } from '../../../tokens/theme';
import type { ColorValue } from '../../../tokens/vocabulary';

/** The hue's two stops the rule, ring and mark draw with. */
export interface BlockquoteHue {
  main: string;
  light: string;
  /** The hue as typed, where the theme moved `main`: the wash is laid from it. */
  declared?: DeclaredRole;
}

/** Same mapping as the web `getColorFromTheme`: `neutral` is the controls' grey 700 over 500. */
export function blockquoteHue(theme: UiTheme, color: ColorValue): BlockquoteHue {
  if (color === 'neutral') return { main: neutralStep(theme, 700), light: neutralStep(theme, 500) };
  const slot = theme.palette[color];
  return { main: slot.main, light: slot.light, declared: slot.declared };
}

/** What a `citation` is laid on, and nothing for a variant that only tints what is behind it. */
const citationGround = (theme: UiTheme, variant: BlockquoteVariant): string | null => {
  if (variant !== 'citation') return null;
  return theme.palette.mode === 'dark'
    ? alpha(theme.palette.background.paper, CITATION_PAPER_ALPHA_DARK)
    : alpha(neutralTones(theme).canvas, CITATION_CANVAS_ALPHA_LIGHT);
};

/**
 * The box the web `Blockquote` styles, in absolute numbers. React Native has no
 * `em` or line-height ratio, so the margin and leading are multiplied out here.
 */
export function blockquoteStyle(theme: UiTheme, variant: BlockquoteVariant, color: ColorValue): ViewStyle {
  const hue = blockquoteHue(theme, color);
  const common: ViewStyle = { position: 'relative', marginVertical: BLOCKQUOTE_FONT_SIZE * BLOCKQUOTE_MARGIN_Y_EM };

  if (variant === 'bordered') {
    return {
      ...common,
      padding: theme.spacing(3),
      borderWidth: BORDERED_BORDER_WIDTH,
      borderColor: alpha(hue.main, BORDERED_BORDER_ALPHA),
      borderRadius: theme.radius.md * CARD_RADIUS_MULTIPLE,
      backgroundColor: alpha(tintOf(hue), BORDERED_WASH_ALPHA),
    };
  }

  if (variant === 'citation') {
    return {
      ...common,
      paddingVertical: theme.spacing(2),
      paddingHorizontal: theme.spacing(3),
      backgroundColor: citationGround(theme, variant) ?? undefined,
      borderWidth: 1,
      borderColor: alpha(theme.palette.divider, CITATION_BORDER_ALPHA),
      borderRadius: theme.radius.md * CARD_RADIUS_MULTIPLE,
      ...(theme.palette.mode === 'dark' ? { boxShadow: ELEVATION_SHADOWS[CITATION_ELEVATION_DARK] } : null),
    };
  }

  return {
    ...common,
    paddingVertical: theme.spacing(2),
    paddingHorizontal: theme.spacing(3),
    borderLeftWidth: DEFAULT_RULE_WIDTH,
    borderLeftColor: hue.main,
    backgroundColor: alpha(tintOf(hue), DEFAULT_WASH_ALPHA),
    borderRadius: theme.radius.md,
  };
}

/** The quote's own type: the body face, larger, looser and italic; `citation` centres it. */
export function blockquoteTextStyle(theme: UiTheme, variant: BlockquoteVariant): TextStyle {
  return {
    fontFamily: theme.typography.fontFamily,
    fontSize: BLOCKQUOTE_FONT_SIZE,
    lineHeight: BLOCKQUOTE_FONT_SIZE * BLOCKQUOTE_LINE_HEIGHT,
    fontStyle: 'italic',
    color: theme.palette.text.primary,
    textAlign: variant === 'citation' ? 'center' : undefined,
  };
}

/**
 * `bordered`'s ring: the web masks a 135° gradient to a 2px frame that reaches
 * 1px out of the padding edge into the border. Here the same frame is a stroked
 * rectangle sized to the box once it is measured (a stroke stretched from a unit
 * box would thicken on the long side), so the first frame shows the border only.
 */
function GradientRing({ hue, radius }: { hue: BlockquoteHue; radius: number }): React.JSX.Element {
  const [from, to] = roleRun(useUiTheme(), hue, ['main', 'light']);
  const [size, setSize] = React.useState<{ width: number; height: number } | null>(null);
  // `useId` writes `:` or `«»`, which a `url(#…)` cannot carry.
  const id = `ring${React.useId().replace(/\W/g, '')}`;
  const onLayout = (event: LayoutChangeEvent): void => {
    const { width, height } = event.nativeEvent.layout;
    setSize((prev) => (prev && prev.width === width && prev.height === height ? prev : { width, height }));
  };
  const half = BORDERED_RING_WIDTH / 2;

  return (
    <View pointerEvents="none" style={styles.ring} onLayout={onLayout} testID="blockquote-ring">
      {size ? (
        <Svg width={size.width} height={size.height}>
          <Defs>
            <LinearGradient id={id} x1="0" y1="0" x2="1" y2="1">
              <Stop offset="0" stopColor={from} />
              <Stop offset="1" stopColor={to} />
            </LinearGradient>
          </Defs>
          <Rect
            x={half}
            y={half}
            width={Math.max(0, size.width - BORDERED_RING_WIDTH)}
            height={Math.max(0, size.height - BORDERED_RING_WIDTH)}
            rx={Math.max(0, radius - half)}
            fill="none"
            stroke={`url(#${id})`}
            strokeWidth={BORDERED_RING_WIDTH}
          />
        </Svg>
      ) : null}
    </View>
  );
}

type QuoteProps = Required<Pick<BlockquoteProps, 'variant' | 'color'>> & Pick<BlockquoteProps, 'author' | 'source' | 'children'>;

/** The mark, the words and whose they are, drawn in the theme of the box they lie on. */
function Quote({ variant, author, source, color, children }: QuoteProps): React.JSX.Element {
  const theme = useUiTheme();
  const text = React.useMemo(() => blockquoteTextStyle(theme, variant), [theme, variant]);
  const hue = blockquoteHue(theme, color);
  // `''` is no author: the web's `author &&` draws nothing for it, and a bare
  // string outside a `Text` would throw here.
  const hasAuthor = Boolean(author);
  const hasSource = Boolean(source);
  const showIcon = variant === 'bordered' || variant === 'citation';
  const citationInk: TextStyle = { fontFamily: theme.typography.fontFamily, color: theme.palette.text.primary };

  return (
    <>
      {variant === 'bordered' ? (
        <GradientRing hue={hue} radius={theme.radius.md * CARD_RADIUS_MULTIPLE} />
      ) : null}
      {showIcon ? (
        <Icon
          glyph={FormatQuote}
          size={QUOTE_MARK_SIZE}
          color={hue.main}
          style={[styles.mark, { top: theme.spacing(1), left: theme.spacing(1) }]}
        />
      ) : null}

      <View>{renderTextChildren(children, text)}</View>

      {hasAuthor || hasSource ? (
        <View style={{ marginTop: theme.spacing(2) }}>
          {hasAuthor ? (
            <RNText style={[citationInk, styles.author, { marginBottom: theme.spacing(0.5) }]}>
              — {author}
            </RNText>
          ) : null}
          {hasSource ? (
            <RNText style={[citationInk, styles.source, { color: theme.palette.text.secondary }]}>{source}</RNText>
          ) : null}
        </View>
      ) : null}
    </>
  );
}

export const Blockquote = React.forwardRef<View, BlockquoteProps>(
  ({ variant = 'default', author, source, color = 'neutral', children, style, ...others }, ref) => {
    const rest = withoutTestIdProps(others);
    const theme = useUiTheme();
    const box = React.useMemo(() => blockquoteStyle(theme, variant, color), [theme, variant, color]);

    return (
      <View ref={ref} {...webRole('blockquote')} testID={resolveTestId(others)} style={[box, style]} {...rest}>
        <OnPageTheme paper={false} fill={citationGround(theme, variant)}>
          <Quote variant={variant} color={color} author={author} source={source}>{children}</Quote>
        </OnPageTheme>
      </View>
    );
  },
);

const styles = StyleSheet.create({
  ring: {
    position: 'absolute',
    top: -BORDERED_RING_OUTSET,
    left: -BORDERED_RING_OUTSET,
    right: -BORDERED_RING_OUTSET,
    bottom: -BORDERED_RING_OUTSET,
  },
  mark: {
    position: 'absolute',
    opacity: QUOTE_MARK_OPACITY,
    transform: [{ rotate: '180deg' }],
  },
  author: {
    opacity: AUTHOR_OPACITY,
    fontSize: AUTHOR_FONT_SIZE,
    lineHeight: AUTHOR_FONT_SIZE * CITATION_LINE_HEIGHT,
    fontWeight: String(AUTHOR_FONT_WEIGHT) as TextStyle['fontWeight'],
    textAlign: 'right',
  },
  source: {
    fontSize: SOURCE_FONT_SIZE,
    lineHeight: SOURCE_FONT_SIZE * CITATION_LINE_HEIGHT,
    textAlign: 'right',
  },
});

Blockquote.displayName = 'Blockquote';
// A `<blockquote>` on the web: a block, on a line of its own.
(Blockquote as InlineLevel).inlineLevel = false;
