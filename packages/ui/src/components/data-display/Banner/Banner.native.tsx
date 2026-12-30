import * as React from 'react';
import { Pressable, StyleSheet, Text as RNText, useWindowDimensions, View, type TextStyle, type ViewStyle } from 'react-native';

import type { BannerAction, BannerProps, BannerVariant } from './Banner.types.native';
import {
  BANNER_BORDER_ALPHA,
  BANNER_CLOSE_ICON_SIZE,
  BANNER_CLOSE_OPACITY,
  BANNER_CONTROL_MIN,
  BANNER_GAP_UNITS,
  BANNER_ICON_SIZE,
  BANNER_MESSAGE,
  BANNER_PADDING_X_UNITS,
  BANNER_PADDING_Y_UNITS,
  BANNER_RADIUS_UNITS,
  BANNER_STACK_BELOW,
  BANNER_STACKED_GAP_UNITS,
  BANNER_TITLE,
  BANNER_WASH_ALPHA,
  bannerAnnouncement,
  bannerTestId,
} from './Banner.metrics';
import { SEMANTIC_SURFACE } from '../Alert/Alert.metrics';
import { Icon } from '../../../icons/Icon.native';
import type { IconName } from '../../../icons/paths.generated';
import { webAria } from '../../../platform/aria';
import { OnPage } from '../../../platform/on-page.native';
import { resolveTestId } from '../../../platform/test-id';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { alpha, darken, lighten } from '../../../tokens/color';
import { paneOf } from '../../../tokens/glass';
import { fillAround, type SurfaceKeys } from '../../../tokens/page-around';
import type { UiPaletteColor, UiTheme } from '../../../tokens/theme';
import { heldOnFill } from '../../../tokens/words-on-fill';
import { Button } from '../../form/Button/Button.native';
import type { InlineLevel } from '../../../platform/inline-level';
import { renderTextChildren } from '../../../platform/text-children';

const VARIANT_ICON: Record<BannerVariant, IconName> = {
  info: 'Info',
  success: 'CheckCircle',
  warning: 'Warning',
  critical: 'Error',
};

/** The variant's hue: `critical` is the theme's `danger` (MUI's `error`). */
export function bannerHue(theme: UiTheme, variant: BannerVariant): UiPaletteColor {
  const map = { info: theme.palette.info, success: theme.palette.success, warning: theme.palette.warning, critical: theme.palette.danger };
  return map[variant];
}

/** The words' ink: the hue pulled toward the mode's absolute, the web's `bannerInk`. */
export function bannerInk(theme: UiTheme, main: string): string {
  return theme.palette.mode === 'dark' ? lighten(main, SEMANTIC_SURFACE.ink) : darken(main, SEMANTIC_SURFACE.ink);
}

/** The hue laid under the words, and under a finger on the close control. */
const bannerWash = (hue: UiPaletteColor): string => alpha(hue.main, BANNER_WASH_ALPHA);

/** The surface: the hue's 10% wash in a 20% hairline, on the web's padding and radius. Below 600px it stacks. */
export function bannerSurface(theme: UiTheme, variant: BannerVariant, stacked: boolean): ViewStyle {
  const hue = bannerHue(theme, variant);
  return {
    flexDirection: stacked ? 'column' : 'row',
    alignItems: stacked ? 'stretch' : 'flex-start',
    gap: theme.spacing(stacked ? BANNER_STACKED_GAP_UNITS : BANNER_GAP_UNITS),
    paddingVertical: theme.spacing(BANNER_PADDING_Y_UNITS),
    paddingHorizontal: theme.spacing(BANNER_PADDING_X_UNITS),
    borderRadius: theme.spacing(BANNER_RADIUS_UNITS),
    borderWidth: 1,
    borderColor: alpha(hue.main, BANNER_BORDER_ALPHA),
    backgroundColor: bannerWash(hue),
  };
}

function titleStyle(ink: string): TextStyle {
  return {
    fontSize: BANNER_TITLE.fontSize,
    lineHeight: BANNER_TITLE.fontSize * BANNER_TITLE.lineHeight,
    fontWeight: String(BANNER_TITLE.fontWeight) as TextStyle['fontWeight'],
    color: ink,
  };
}

function messageStyle(ink: string, onFill: boolean): TextStyle {
  return {
    fontSize: BANNER_MESSAGE.fontSize,
    lineHeight: BANNER_MESSAGE.fontSize * BANNER_MESSAGE.lineHeight,
    // No fade on a fill: the ink is held there at the number itself.
    opacity: onFill ? 1 : BANNER_MESSAGE.opacity,
    color: ink,
  };
}

function ActionButton({ action, variant, testID }: { action: BannerAction; variant: BannerVariant; testID: string }): React.JSX.Element {
  const theme = useUiTheme();
  const hue = bannerHue(theme, variant);
  const primary = action.variant === 'primary';
  return (
    <Button
      variant={primary ? 'solid' : 'outline'}
      color={variant === 'critical' ? 'danger' : variant}
      size="sm"
      onClick={action.onClick}
      testID={testID}
      style={{
        minHeight: BANNER_CONTROL_MIN,
        ...(primary ? {} : { borderColor: hue.main }),
      }}
    >
      {action.label}
    </Button>
  );
}

type TextProps = Pick<BannerProps, 'title' | 'description' | 'children'> & { ink: string; testId: string };

/** The sentence: the title, the description, and any child content. */
function BannerText({ title, description, children, ink, testId }: TextProps): React.JSX.Element {
  const theme: UiTheme & SurfaceKeys = useUiTheme();
  const message = messageStyle(ink, fillAround(theme) !== undefined);
  return (
    <View style={styles.content}>
      {title ? (
        <RNText testID={bannerTestId(testId, 'title')} style={titleStyle(ink)}>
          {title}
        </RNText>
      ) : null}
      {description ? (
        <RNText testID={bannerTestId(testId, 'message')} style={message}>
          {description}
        </RNText>
      ) : null}
      {renderTextChildren(children, message)}
    </View>
  );
}

interface TrailingProps {
  actions: readonly BannerAction[];
  dismissible: boolean;
  dismissLabel?: string;
  onDismiss: () => void;
  variant: BannerVariant;
  stacked: boolean;
  ink: string;
  testId: string;
}

/** The actions, then the X; below 600px a full-width row with the X at its end. */
function BannerTrailing({ actions, dismissible, dismissLabel, onDismiss, variant, stacked, ink, testId }: TrailingProps): React.JSX.Element {
  const theme = useUiTheme();
  const hue = bannerHue(theme, variant);
  return (
    <View style={[styles.trailing, stacked ? styles.trailingStacked : null, { gap: theme.spacing(1) }]}>
      {actions.length > 0 ? (
        <View style={[styles.actions, { gap: theme.spacing(1) }]}>
          {actions.map((action, index) => (
            <ActionButton key={index} action={action} variant={variant} testID={bannerTestId(testId, 'action')} />
          ))}
        </View>
      ) : null}
      {dismissible ? (
        <Pressable
          role="button"
          aria-label={dismissLabel}
          onPress={onDismiss}
          testID={bannerTestId(testId, 'close')}
          style={({ pressed }) => [
            styles.close,
            { opacity: pressed ? 1 : BANNER_CLOSE_OPACITY, borderRadius: BANNER_CONTROL_MIN / 2 },
            pressed ? { backgroundColor: bannerWash(hue) } : null,
          ]}
        >
          <Icon name="Close" size={BANNER_CLOSE_ICON_SIZE} color={ink} />
        </Pressable>
      ) : null}
    </View>
  );
}

/**
 * The native `Banner`: the web's message strip on `View`s. At 600px and up it
 * is one row — icon, sentence, actions, X; below, the icon and the sentence
 * stay one row and the actions follow with the X at the row's end (FUT-6973).
 */
export function Banner({
  variant = 'info',
  title,
  description,
  icon,
  dismissible = false,
  dismissLabel,
  onDismiss,
  actions = [],
  sticky: _sticky,
  fullWidth: _fullWidth,
  children,
  ...ids
}: BannerProps): React.JSX.Element | null {
  const theme = useUiTheme();
  const { width } = useWindowDimensions();
  const [visible, setVisible] = React.useState(true);
  if (!visible) return null;

  const stacked = width < BANNER_STACK_BELOW;
  const testId = resolveTestId(ids) ?? 'banner';
  const hue = bannerHue(theme, variant);
  const ink = heldOnFill(theme, bannerInk(theme, hue.main), paneOf(hue.main, BANNER_WASH_ALPHA));
  const { role, live } = bannerAnnouncement(variant);
  const dismiss = () => {
    setVisible(false);
    onDismiss?.();
  };

  return (
    <View
      role={role}
      aria-live={live}
      accessibilityLiveRegion={live}
      {...webAria({ 'aria-atomic': 'true' })}
      // A tab stop, as the web banner is (`tabIndex={0}`), so a keyboard reaches the message first.
      tabIndex={0}
      testID={testId}
      style={bannerSurface(theme, variant, stacked)}
    >
      <OnPage letsThrough off wash={bannerWash(hue)}>
        <View style={styles.main}>
          <View aria-hidden testID={bannerTestId(testId, 'icon')} style={styles.icon}>
            {icon == null ? <Icon name={VARIANT_ICON[variant]} size={BANNER_ICON_SIZE} color={hue.main} /> : renderTextChildren(icon, { color: hue.main })}
          </View>
          <BannerText title={title} description={description} ink={ink} testId={testId}>
            {children}
          </BannerText>
        </View>
        {actions.length > 0 || dismissible ? (
          <BannerTrailing
            actions={actions}
            dismissible={dismissible}
            dismissLabel={dismissLabel}
            onDismiss={dismiss}
            variant={variant}
            stacked={stacked}
            ink={ink}
            testId={testId}
          />
        ) : null}
      </OnPage>
    </View>
  );
}

(Banner as InlineLevel).inlineLevel = false;

const styles = StyleSheet.create({
  main: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, flexGrow: 1, flexShrink: 1, minWidth: 0 },
  icon: { marginTop: 2, flexShrink: 0 },
  content: { flex: 1, minWidth: 0 },
  trailing: { flexDirection: 'row', alignItems: 'center', flexShrink: 0 },
  trailingStacked: { justifyContent: 'space-between' },
  actions: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', flexShrink: 1 },
  close: { width: BANNER_CONTROL_MIN, height: BANNER_CONTROL_MIN, alignItems: 'center', justifyContent: 'center' },
});
