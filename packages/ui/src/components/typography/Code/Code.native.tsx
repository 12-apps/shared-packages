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

import {
  BLOCK_BORDER_ALPHA,
  BLOCK_GROUND_ALPHA,
  BLOCK_SIZES,
  CHIP_BORDER_ALPHA,
  CHIP_HOVER_PAPER_ALPHA_DARK,
  CHIP_PAPER_ALPHA_DARK,
  CODE_LINE_HEIGHT,
  COPIED_FLASH_MS,
  COPY_BUTTON_SIZE,
  COPY_ICON_SIZE,
  COPYABLE_PADDING_RIGHT,
  GUTTER_GAP_EM,
  GUTTER_MIN_WIDTH_EM,
  HIGHLIGHT_BORDER_ALPHA,
  HIGHLIGHT_RULE_WIDTH,
  HIGHLIGHT_WASH_ALPHA,
  INLINE_BORDER_ALPHA,
  INLINE_SIZES,
  INLINE_WASH_ALPHA,
  LANGUAGE_CLEARANCE,
  LANGUAGE_FONT_SIZE,
  LANGUAGE_FONT_WEIGHT,
  LANGUAGE_INK_ALPHA,
  LANGUAGE_PADDING,
  type CodeStep,
} from './Code.metrics';
import { copyCode } from './Code.copy.native';
import type { CodeProps, CodeVariant } from './Code.types.native';
import { EN_US_UI_LABELS } from '../../../en-US.labels';
import Check from '../../../icons/glyphs/Check';
import ContentCopy from '../../../icons/glyphs/ContentCopy';
import { Icon } from '../../../icons/Icon.native';
import { webRole } from '../../../platform/aria';
import type { InlineLevel } from '../../../platform/inline-level';
import { resolveTestId, withoutTestIdProps } from '../../../platform/test-id';
import { OnPageTheme } from '../../../provider/PageTheme.native';
import { pageAround } from '../../../tokens/page-around';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { alpha } from '../../../tokens/color';
import { tintOf } from '../../../tokens/declared-role';
import { ABSOLUTE_INK, ELEVATION_SHADOWS } from '../../../tokens/ink.core';
import { neutralTones } from '../../../tokens/neutral-tones';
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
  const dark = theme.palette.mode === 'dark';
  const color =
    variant === 'inline'
      ? dark
        ? theme.palette.primary.main
        : theme.palette.primary.dark
      : variant === 'block' && dark
        ? ABSOLUTE_INK.white
        : theme.palette.text.primary;
  return {
    fontFamily: monospace(theme),
    color,
    ...(step ? { fontSize: step.fontSize, lineHeight: step.fontSize * CODE_LINE_HEIGHT } : null),
  };
}

/** `inline`'s box: the primary hue's wash and hairline round the text, padded by the step. */
export function inlineCodeStyle(theme: UiTheme, size: SizeValue): TextStyle {
  const step = stepFor(INLINE_SIZES, size);
  return {
    ...codeTextStyle(theme, 'inline', size),
    backgroundColor: alpha(tintOf(theme.palette.primary), INLINE_WASH_ALPHA),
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

/** The two ends of `highlight`'s ground. */
const highlightWashes = ({ palette }: UiTheme): [string, string] => [
  alpha(tintOf(palette.primary), HIGHLIGHT_WASH_ALPHA),
  alpha(tintOf(palette.secondary), HIGHLIGHT_WASH_ALPHA),
];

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
  const tones = neutralTones(theme);
  return {
    ...frame,
    backgroundColor: alpha(theme.palette.mode === 'dark' ? tones.inverseSurface : tones.surface, BLOCK_GROUND_ALPHA),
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
    backgroundColor: dark
      ? alpha(theme.palette.background.paper, CHIP_PAPER_ALPHA_DARK)
      : theme.palette.background.paper,
    borderWidth: 1,
    borderColor: alpha(theme.palette.divider, CHIP_BORDER_ALPHA),
    ...(dark ? null : { boxShadow: ELEVATION_SHADOWS[1] }),
  };
};

/** `highlight`'s ground: primary to secondary at 10%, corner to corner, stretched from a unit box. */
function HighlightFill({ theme }: { theme: UiTheme }): React.JSX.Element {
  // `useId` writes `:` or `«»`, which a `url(#…)` cannot carry.
  const id = `code${React.useId().replace(/\W/g, '')}`;
  const [from, to] = highlightWashes(theme);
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

/** What stands on a ground this block paints, inside a filled surface; on the page the theme is the page's already. */
function OnGround({ fills, children }: { fills: readonly string[]; children: React.ReactNode }): React.JSX.Element {
  const filled = pageAround(useUiTheme()) !== undefined;
  return (
    <OnPageTheme paper={false} fill={filled ? { fills } : undefined}>
      {children}
    </OnPageTheme>
  );
}

const chipFills = (theme: UiTheme): string[] => [String(chipStyle(theme).backgroundColor)];

function CopyGlyph({ copied }: { copied: boolean }): React.JSX.Element {
  const { success, action } = useUiTheme().palette;
  return <Icon glyph={copied ? Check : ContentCopy} size={COPY_ICON_SIZE} color={copied ? success.main : action.active} />;
}

function LanguageName({ language }: { language: string | undefined }): React.JSX.Element {
  const theme = useUiTheme();
  return (
    <RNText style={[styles.languageText, { fontFamily: monospace(theme), color: alpha(theme.palette.text.primary, LANGUAGE_INK_ALPHA) }]}>
      {language}
    </RNText>
  );
}

/** The copy button, with its own two-second "copied" flash. Non-string `children` are a no-op, as on the web. */
function CodeCopyButton({
  source,
  copyLabel,
  copiedLabel,
}: {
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
    if (!(await copyCode(source)) || !mounted.current) return;
    setCopied(true);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setCopied(false), COPIED_FLASH_MS);
  };

  const dark = theme.palette.mode === 'dark';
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
              backgroundColor: dark ? alpha(theme.palette.background.paper, CHIP_HOVER_PAPER_ALPHA_DARK) : neutralTones(theme).surface,
            }
          : null,
      ]}
    >
      <OnGround fills={chipFills(theme)}>
        <CopyGlyph copied={copied} />
      </OnGround>
    </Pressable>
  );
}

/**
 * Each line beside its number; the gutter is three digits wide at least, one em
 * from the code, and in `text.secondary` (an opacity on the code's ink fell under 4.5:1).
 */
function NumberedLines({ source, text }: { source: string; text: TextStyle }): React.JSX.Element {
  const theme = useUiTheme();
  const em = text.fontSize ?? 14;
  return (
    <View {...webRole('code')}>
      {source.split('\n').map((line, index) => (
        // The line's number is its identity here: lines are never reordered, only edited.
        <View key={index} style={styles.row}>
          <RNText
            selectable={false}
            style={[text, styles.gutter, { color: theme.palette.text.secondary, minWidth: GUTTER_MIN_WIDTH_EM * em, marginRight: GUTTER_GAP_EM * em }]}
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

/** What lies on a block's ground: the code, with the badge and the copy button over it. */
function BlockContent({
  variant,
  size,
  language,
  copyable = false,
  copyLabel = EN_US_UI_LABELS.code.copy,
  copiedLabel = EN_US_UI_LABELS.code.copied,
  lineNumbers = false,
  children,
}: Omit<CodeBlockProps, 'style' | 'rest'>): React.JSX.Element {
  const theme = useUiTheme();
  const showLanguage = Boolean(language);
  const text = codeTextStyle(theme, variant, size);
  const args = { variant, size, copyable, labelled: showLanguage };
  return (
    <>
      <ScrollView horizontal style={blockCodeViewport(args)} contentContainerStyle={blockCodePadding(theme, args)}>
        {lineNumbers && typeof children === 'string' ? (
          <NumberedLines source={children} text={text} />
        ) : (
          <RNText {...webRole('code')} style={text}>
            {children}
          </RNText>
        )}
      </ScrollView>
      {showLanguage ? (
        <View style={[chipStyle(theme), styles.language, { left: theme.spacing(2), borderRadius: theme.radius.md / 2 }]}>
          <OnGround fills={chipFills(theme)}>
            <LanguageName language={language} />
          </OnGround>
        </View>
      ) : null}
      {copyable ? <CodeCopyButton source={children} copyLabel={copyLabel} copiedLabel={copiedLabel} /> : null}
    </>
  );
}

/** `block` and `highlight`: a horizontal scroll that never wraps, with the badge and the copy button. */
const CodeBlock = React.forwardRef<View, CodeBlockProps>(({ style, testID, rest, ...content }, ref) => {
  const theme = useUiTheme();
  const { variant } = content;
  const frame = blockCodeStyle(theme, variant);
  return (
    <View ref={ref} testID={testID} style={[frame, style]} {...rest}>
      {variant === 'highlight' ? <HighlightFill theme={theme} /> : null}
      <OnGround fills={variant === 'highlight' ? highlightWashes(theme) : [String(frame.backgroundColor)]}>
        <BlockContent {...content} />
      </OnGround>
    </View>
  );
});
CodeBlock.displayName = 'CodeBlock';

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
