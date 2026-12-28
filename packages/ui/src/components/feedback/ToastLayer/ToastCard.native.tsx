import * as React from 'react';
import { ActivityIndicator, Animated, Platform, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { InverseTheme } from './toast-inverse.native';
import { inverseColors } from './toast-inverse.core';
import {
  TOAST_BUTTON_MIN,
  TOAST_GLYPH_SIZE,
  TOAST_SENTENCE_BASIS,
  TOAST_SPINNER,
  TOAST_SURFACE,
} from './ToastLayer.metrics';
import { AnnounceLevelContext } from './ToastLayer.native';
import type {
  ToastCardAction,
  ToastCardProps,
  ToastCardSeverity,
  ToastCardSignal,
  ToastNoteProps,
  ToastSurfaceProps,
} from './ToastLayer.types.native';
import { Icon } from '../../../icons/Icon.native';
import { nodeText, useAnnouncement } from '../../../platform/announce.native';
import { CSS_EASINGS } from '../../../platform/css-easing.native';
import { useEntrance } from '../../../platform/entrance.native';
import type { InlineLevel } from '../../../platform/inline-level';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { alpha } from '../../../tokens/color';
import { BLACK, drop } from '../../../tokens/shadow';
import type { UiTheme } from '../../../tokens/theme';
import { Button } from '../../form/Button/Button.native';
import { Text } from '../../typography/Text/Text.native';

const ICONS = {
  success: 'CheckCircle',
  info: 'Info',
  warning: 'WarningAmber',
  error: 'ErrorOutline',
} as const satisfies Record<ToastCardSignal, string>;

/** Design px at the theme's density, as the web's `rem()`. */
const dp = (theme: UiTheme, design: number): number => design * theme.density.factor;

/** A signal's colour that reads on the card. `theme` is the card's own (inverse) theme, as on the web. */
export function signalOnInverse(theme: UiTheme, severity: ToastCardSignal): string {
  const colour = theme.palette[severity === 'error' ? 'danger' : severity];
  return theme.palette.mode === 'dark' ? colour.light : colour.dark;
}

/** Decorative, both of them: the words say it. */
function SeverityMark({ severity }: { severity: ToastCardSeverity }): React.JSX.Element | null {
  const theme = useUiTheme();
  if (severity === 'neutral') return null;
  if (severity === 'loading') {
    return (
      <ActivityIndicator
        aria-hidden
        testID="toast-spinner"
        size={Platform.OS === 'ios' ? 'small' : dp(theme, TOAST_SPINNER.size)}
        color={theme.palette.text.primary}
      />
    );
  }
  return (
    <View style={styles.mark}>
      <Icon name={ICONS[severity]} size={dp(theme, TOAST_GLYPH_SIZE)} color={signalOnInverse(theme, severity)} />
    </View>
  );
}

/** The inverse card: its ground, corner, shadow and entrance. `style` places it and pads it, never paints it. */
function Surface({ children, testId, style }: ToastSurfaceProps & { style?: StyleProp<ViewStyle> }): React.JSX.Element {
  const theme = useUiTheme();
  const { radius, shadow, enterMs, enterFromY } = TOAST_SURFACE;
  const entered = useEntrance(true, { durationMs: enterMs, easing: CSS_EASINGS['ease-out'] });
  const translateY = entered.interpolate({ inputRange: [0, 1], outputRange: [dp(theme, enterFromY), 0] });
  return (
    <Animated.View
      testID={testId}
      style={[
        styles.surface,
        {
          backgroundColor: inverseColors(theme).ground,
          borderRadius: dp(theme, radius),
          boxShadow: drop(dp(theme, shadow.y), dp(theme, shadow.blur), alpha(BLACK, shadow.alpha)),
          opacity: entered,
          transform: [{ translateY }],
        },
        style,
      ]}
    >
      <InverseTheme>{children}</InverseTheme>
    </Animated.View>
  );
}

/**
 * The inverse frame alone, for a host that draws its own body inside it. Same
 * ground, corner and shadow as the packaged card; the subtree reads the inverse
 * palette, unfilled buttons included.
 */
export function ToastSurface(props: ToastSurfaceProps): React.JSX.Element {
  return <Surface {...props} />;
}

(ToastSurface as InlineLevel).inlineLevel = false;

/** The quiet line under a queue, on the same surface. */
export function ToastNote({ children, testId }: ToastNoteProps): React.JSX.Element {
  const theme = useUiTheme();
  useAnnouncement(children, 'polite');
  return (
    <View aria-live="polite" style={styles.note}>
      <Surface testId={testId} style={{ paddingHorizontal: theme.spacing(1.5), paddingVertical: theme.spacing(0.25) }}>
        <Text variant="caption">{children}</Text>
      </Surface>
    </View>
  );
}

(ToastNote as InlineLevel).inlineLevel = false;

type CardButtonsProps<A extends ToastCardAction> = Pick<
  ToastCardProps<A>,
  'actions' | 'dismissible' | 'dismissLabel' | 'onAction' | 'onClose'
> & { testId: string };

function CardButtons<A extends ToastCardAction>({
  actions,
  dismissible,
  dismissLabel,
  testId,
  onAction,
  onClose,
}: CardButtonsProps<A>): React.JSX.Element | null {
  const theme = useUiTheme();
  if (actions.length === 0 && !dismissible) return null;
  return (
    <View style={[styles.actions, { gap: theme.spacing(0.5) }]}>
      {actions.map((action) => (
        <Button
          key={action.label}
          variant="ghost"
          color="neutral"
          size="sm"
          weight="bold"
          minTapHeight={TOAST_BUTTON_MIN}
          disabled={action.disabled}
          onClick={() => onAction(action)}
          dataTestId={action.testId ?? `${testId}-action`}
        >
          {action.label}
        </Button>
      ))}
      {dismissible && (
        <Button
          variant="ghost"
          color="neutral"
          size="sm"
          tapSize={TOAST_BUTTON_MIN}
          aria-label={dismissLabel}
          onClick={onClose}
          dataTestId={`${testId}-close`}
          icon={<Icon name="Close" size={dp(theme, TOAST_GLYPH_SIZE)} />}
        />
      )}
    </View>
  );
}

/** What is spoken: the lead, then the sentence. */
const spoken = (title: string | undefined, message: React.ReactNode): string =>
  title === undefined ? nodeText(message) : `${title}. ${nodeText(message)}`;

/** One toast as drawn. The sentence takes the row and the buttons drop under it when both do not fit. */
export function ToastCard<A extends ToastCardAction>({
  message,
  severity,
  title,
  testId = 'toast',
  ...buttons
}: ToastCardProps<A>): React.JSX.Element {
  const theme = useUiTheme();
  useAnnouncement(spoken(title, message), React.useContext(AnnounceLevelContext));
  const row: ViewStyle = { columnGap: theme.spacing(1.5), rowGap: theme.spacing(0.5) };
  const sentence: ViewStyle = {
    flexBasis: dp(theme, TOAST_SENTENCE_BASIS),
    gap: theme.spacing(1.25),
    paddingVertical: theme.spacing(0.5),
  };
  return (
    <Surface testId={testId} style={{ paddingHorizontal: theme.spacing(1.5), paddingVertical: theme.spacing(1) }}>
      <View style={[styles.row, row]}>
        <View style={[styles.sentence, sentence]}>
          <SeverityMark severity={severity} />
          <View style={styles.words}>
            <Text variant="body" size="sm" dataTestId={`${testId}-message`}>
              {title !== undefined && (
                <Text variant="body" size="sm" weight="bold">{`${title} · `}</Text>
              )}
              {message}
            </Text>
          </View>
        </View>
        <CardButtons {...buttons} testId={testId} />
      </View>
    </Surface>
  );
}

(ToastCard as InlineLevel).inlineLevel = false;

const styles = StyleSheet.create({
  surface: { pointerEvents: 'auto' },
  note: { alignSelf: 'center', pointerEvents: 'box-none' },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center' },
  sentence: { flexDirection: 'row', alignItems: 'center', flexGrow: 1, flexShrink: 1, minWidth: 0 },
  mark: { flexShrink: 0 },
  words: { flexShrink: 1, minWidth: 0 },
  // A device has no `nowrap` row to overflow into: more buttons than the card is wide wrap.
  actions: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'flex-end', marginLeft: 'auto', flexShrink: 1, maxWidth: '100%' },
});
