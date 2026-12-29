import * as React from 'react';
import {
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text as RNText,
  View,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

import { blockGround, chipGround, chipHoverGround, codeInk, copyIconInk, gutterInk, highlightStops, inlineGround, languageInk } from './Code.inks';
import {
  BLOCK_BORDER_ALPHA,
  BLOCK_SIZES,
  CHIP_BORDER_ALPHA,
  CODE_LINE_HEIGHT,
  COPIED_FLASH_MS,
  COPY_BUTTON_SIZE,
  COPY_ICON_SIZE,
  COPYABLE_PADDING_RIGHT,
  GUTTER_GAP_EM,
  GUTTER_MIN_WIDTH_EM,
  HIGHLIGHT_BORDER_ALPHA,
  HIGHLIGHT_RULE_WIDTH,
  INLINE_BORDER_ALPHA,
  INLINE_SIZES,
  LANGUAGE_CLEARANCE,
  LANGUAGE_FONT_SIZE,
  LANGUAGE_FONT_WEIGHT,
  LANGUAGE_PADDING,
  type CodeStep,
} from './Code.metrics';
import { copyText } from '../../utility/copyText/copyText.native';
import type { CodeProps, CodeVariant } from './Code.types.native';
import { EN_US_UI_LABELS } from '../../../en-US.labels';
import Check from '../../../icons/glyphs/Check';
import ContentCopy from '../../../icons/glyphs/ContentCopy';
import { Icon } from '../../../icons/Icon.native';
import { asPage } from '../../../platform/as-page.native';
import { webRole } from '../../../platform/aria';
import type { InlineLevel } from '../../../platform/inline-level';
import { resolveTestId, withoutTestIdProps } from '../../../platform/test-id';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { alpha } from '../../../tokens/color';
import { ELEVATION_SHADOWS } from '../../../tokens/ink.core';
import type { UiTheme } from '../../../tokens/theme';
import type { SizeValue } from '../../../tokens/vocabulary';

/** The host's monospace, or the platform's own — the web names its stack. */
const monospace = (theme: UiTheme): string | undefined =>
  theme.typography.monospaceFontFamily ?? Platform.select({ ios: 'Menlo', android: 'monospace', default: 'monospace' });

/** `xl` has no step on the web either: no padding, and the type around it. */
const stepFor = (table: Record<Exclude<SizeValue, 'xl'>, CodeStep>, size: SizeValue): CodeStep | undefined =>
  size === 'xl' ? undefined : table[size];

/** The code's own type: monospace at the step's size and the block's 1.5 leading. */
export function codeTextStyle(theme: UiTheme, variant: CodeVariant, size: SizeValue): TextStyle {
  const step = stepFor(variant === 'inline' ? INLINE_SIZES : BLOCK_SIZES, size);
  return {
    fontFamily: monospace(theme),
    color: codeInk(theme, variant),
    ...(step ? { fontSize: step.fontSize, lineHeight: step.fontSize * CODE_LINE_HEIGHT } : null),
  };
}

/** `inline`'s box: the primary hue's wash and hairline round the text, padded by the step. */
export function inlineCodeStyle(theme: UiTheme, size: SizeValue): TextStyle {
  const step = stepFor(INLINE_SIZES, size);
  return {
    ...codeTextStyle(theme, 'inline', size),
    backgroundColor: inlineGround(theme),
    borderWidth: 1,
    borderColor: alpha(theme.palette.primary.main, INLINE_BORDER_ALPHA),
    borderRadius: theme.radius.md,
    ...(step ? { paddingVertical: step.padding[0], paddingHorizontal: step.padding[1] } : null),
  };
}

export interface BlockCodeArgs {
  variant: Exclude<CodeVariant, 'inline'>;
  size: SizeValue;
  copyable: boolean;
  labelled: boolean;
}

/** A block's frame: the ground (a gradient for `highlight`, drawn apart), the hairline and the rule. */
export function blockCodeStyle(theme: UiTheme, variant: BlockCodeArgs['variant']): ViewStyle {
  const frame: ViewStyle = { position: 'relative', borderRadius: theme.radius.md, borderWidth: 1, overflow: 'hidden' };
  if (variant === 'highlight') {
    return {
      ...frame,
      borderColor: alpha(theme.palette.primary.main, HIGHLIGHT_BORDER_ALPHA),
      borderLeftWidth: HIGHLIGHT_RULE_WIDTH,
      borderLeftColor: theme.palette.primary.main,
    };
  }
  return {
    ...frame,
    backgroundColor: blockGround(theme),
    borderColor: alpha(theme.palette.divider, BLOCK_BORDER_ALPHA),
  };
}

/** The block's padding, which scrolls with the code: the step's, then room for the badge and the button. */
export function blockCodePadding(theme: UiTheme, a: BlockCodeArgs): ViewStyle {
  const step = stepFor(BLOCK_SIZES, a.size);
  const [vertical, horizontal] = step ? step.padding : [0, 0];
  return {
    paddingTop: a.labelled ? theme.spacing(2) + LANGUAGE_CLEARANCE : vertical,
    paddingBottom: vertical,
    paddingLeft: horizontal,
    // A copyable block's right room is the viewport's 60px margin alone, so it is no wider than the web's.
    paddingRight: a.copyable ? 0 : horizontal,
    // Tall enough for the copy button and a spacing unit above and below it.
    ...(a.copyable ? { minHeight: COPY_BUTTON_SIZE + theme.spacing(2) } : null),
  };
}

/**
 * The copy button sits 8px from the frame's top right corner. A copyable
 * block's scroll viewport stops 60px short of that edge, so a long line
 * scrolls left of the button instead of running under it.
 */
export function blockCodeViewport(a: BlockCodeArgs): ViewStyle {
  return a.copyable ? { marginRight: COPYABLE_PADDING_RIGHT } : {};
}

/** The badge's and the button's ground: the paper, see-through in dark mode, lifted in light. */
const chipStyle = (theme: UiTheme): ViewStyle => {
  const dark = theme.palette.mode === 'dark';
  return {
    position: 'absolute',
    top: theme.spacing(1),
    backgroundColor: chipGround(theme),
    borderWidth: 1,
    borderColor: alpha(theme.palette.divider, CHIP_BORDER_ALPHA),
    ...(dark ? null : { boxShadow: ELEVATION_SHADOWS[1] }),
  };
};

/** `highlight`'s ground: primary to secondary at 10%, corner to corner, stretched from a unit box. */
function HighlightFill({ theme }: { theme: UiTheme }): React.JSX.Element {
  // `useId` writes `:` or `«»`, which a `url(#…)` cannot carry.
  const [from, to] = highlightStops(theme);
  const id = `code${React.useId().replace(/\W/g, '')}`;
  return (
    <Svg
      width="100%"
      height="100%"
      viewBox="0 0 1 1"
      preserveAspectRatio="none"
      style={StyleSheet.absoluteFill}
      pointerEvents="none"
    >
      <Defs>
        <LinearGradient id={id} x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor={from} />
          <Stop offset="1" stopColor={to} />
        </LinearGradient>
      </Defs>
      <Rect width="1" height="1" fill={`url(#${id})`} />
    </Svg>
  );
}

/** The copy button, with its own two-second "copied" flash. Non-string `children` are a no-op, as on the web. */
function CodeCopyButton({
  variant,
  source,
  copyLabel,
  copiedLabel,
}: {
  variant: string;
  source: React.ReactNode;
  copyLabel: string;
  copiedLabel: string;
}): React.JSX.Element {
  const theme = useUiTheme();
  const [copied, setCopied] = React.useState(false);
  const timer = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const mounted = React.useRef(true);

  React.useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      if (timer.current) clearTimeout(timer.current);
    };
  }, []);

  const handleCopy = async (): Promise<void> => {
    if (typeof source !== 'string') return;
    if (!(await copyText(source)) || !mounted.current) return;
    setCopied(true);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setCopied(false), COPIED_FLASH_MS);
  };

  return (
    <Pressable
      role="button"
      aria-label={copied ? copiedLabel : copyLabel}
      tabIndex={0}
      testID="code-copy-button"
      onPress={() => void handleCopy()}
      style={({ pressed }) => [
        chipStyle(theme),
        styles.copy,
        { right: theme.spacing(1) },
        pressed
          ? {
              backgroundColor: chipHoverGround(theme),
            }
          : null,
      ]}
    >
      <Icon
        glyph={copied ? Check : ContentCopy}
        size={COPY_ICON_SIZE}
        color={copyIconInk(theme, variant, copied)}
      />
    </Pressable>
  );
}

/**
 * Each line beside its number; the gutter is three digits wide at least, one em
 * from the code, and in the muted ink held on the block.
 */
function NumberedLines({ variant, source, text }: { variant: string; source: string; text: TextStyle }): React.JSX.Element {
  const theme = useUiTheme();
  const em = text.fontSize ?? 14;
  return (
    <View {...webRole('code')}>
      {source.split('\n').map((line, index) => (
        // The line's number is its identity here: lines are never reordered, only edited.
        <View key={index} style={styles.row}>
          <RNText
            selectable={false}
            style={[text, styles.gutter, { color: gutterInk(theme, variant), minWidth: GUTTER_MIN_WIDTH_EM * em, marginRight: GUTTER_GAP_EM * em }]}
          >
            {index + 1}
          </RNText>
          <RNText style={text}>{line}</RNText>
        </View>
      ))}
    </View>
  );
}

type CodeBlockProps = Omit<CodeProps, 'variant' | 'size' | 'style'> & {
  variant: 'block' | 'highlight';
  size: NonNullable<CodeProps['size']>;
  style: StyleProp<ViewStyle>;
  rest: Record<string, unknown>;
};

/** `block` and `highlight`: a horizontal scroll that never wraps, with the badge and the copy button. */
const Listing = React.forwardRef<View, CodeBlockProps>(
  (
    {
      variant,
      size,
      language,
      copyable = false,
      copyLabel = EN_US_UI_LABELS.code.copy,
      copiedLabel = EN_US_UI_LABELS.code.copied,
      lineNumbers = false,
      children,
      style,
      testID,
      rest,
    },
    ref,
  ) => {
    const theme = useUiTheme();
    const showLanguage = Boolean(language);
    const text = codeTextStyle(theme, variant, size);
    const args = { variant, size, copyable, labelled: showLanguage };
    const padding = blockCodePadding(theme, args);
    const viewport = blockCodeViewport(args);

    return (
      <View ref={ref} testID={testID} style={[blockCodeStyle(theme, variant), style]} {...rest}>
        {variant === 'highlight' ? <HighlightFill theme={theme} /> : null}
        <ScrollView horizontal style={viewport} contentContainerStyle={padding}>
          {lineNumbers && typeof children === 'string' ? (
            <NumberedLines variant={variant} source={children} text={text} />
          ) : (
            <RNText {...webRole('code')} style={text}>
              {children}
            </RNText>
          )}
        </ScrollView>
        {showLanguage ? (
          <View style={[chipStyle(theme), styles.language, { left: theme.spacing(2), borderRadius: theme.radius.md / 2 }]}>
            <RNText
              style={[
                styles.languageText,
                { fontFamily: monospace(theme), color: languageInk(theme, variant) },
              ]}
            >
              {language}
            </RNText>
          </View>
        ) : null}
        {copyable ? <CodeCopyButton variant={variant} source={children} copyLabel={copyLabel} copiedLabel={copiedLabel} /> : null}
      </View>
    );
  },
);
Listing.displayName = 'CodeBlock';

/** The block is its own paper; `highlight` is a wash over what lies around it. */
const CodeBlock = asPage(Listing, ({ variant }) => ({ off: variant !== 'block' }));

export const Code = React.forwardRef<View, CodeProps>(
  ({ variant = 'inline', size = 'md', children, style, ...others }, ref) => {
    const testID = resolveTestId(others);
    const { language, copyable, copyLabel, copiedLabel, lineNumbers, ...rest } = withoutTestIdProps(others);
    const theme = useUiTheme();
    if (variant === 'block' || variant === 'highlight') {
      const block = { language, copyable, copyLabel, copiedLabel, lineNumbers, testID, rest };
      return (
        <CodeBlock ref={ref} variant={variant} size={size} style={style as StyleProp<ViewStyle>} {...block}>
          {children}
        </CodeBlock>
      );
    }
    return (
      <RNText ref={ref as React.Ref<RNText>} testID={testID} style={[inlineCodeStyle(theme, size), style]} {...rest}>
        <RNText {...webRole('code')}>{children}</RNText>
      </RNText>
    );
  },
);

const styles = StyleSheet.create({
  row: { flexDirection: 'row' },
  gutter: { textAlign: 'right' },
  copy: {
    width: COPY_BUTTON_SIZE,
    height: COPY_BUTTON_SIZE,
    borderRadius: COPY_BUTTON_SIZE / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  language: { paddingVertical: LANGUAGE_PADDING[0], paddingHorizontal: LANGUAGE_PADDING[1] },
  languageText: {
    fontSize: LANGUAGE_FONT_SIZE,
    lineHeight: LANGUAGE_FONT_SIZE * CODE_LINE_HEIGHT,
    fontWeight: String(LANGUAGE_FONT_WEIGHT) as TextStyle['fontWeight'],
  },
});

Code.displayName = 'Code';
// A `<span>` on the web when `inline` (the default), a `<div>` for a block.
(Code as InlineLevel).inlineLevel = ({ variant }) => variant === undefined || variant === 'inline';
