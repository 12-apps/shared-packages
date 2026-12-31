import * as React from 'react';
import { Platform, Pressable, StyleSheet, Text as RNText, View, type StyleProp, type ViewStyle } from 'react-native';

import { UploadFeedback } from './UploadButton.feedback.native';
import { UPLOAD_BUTTON_VARIANT, UPLOAD_DROPZONE, UPLOAD_TINT } from './UploadButton.metrics';
import { usePickerUpload } from './UploadButton.picker.native';
import type { UploadButtonProps } from './UploadButton.types.native';
import type { UploadButtonCopy } from '../../../copy';
import AttachFileOutlined from '../../../icons/glyphs/AttachFileOutlined';
import CloudUploadOutlined from '../../../icons/glyphs/CloudUploadOutlined';
import { Icon } from '../../../icons/Icon.native';
import { webAria } from '../../../platform/aria';
import { useFocusRing } from '../../../platform/focus-ring.native';
import type { InlineLevel } from '../../../platform/inline-level';
import { resolveTestId } from '../../../platform/test-id';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { markedEdge, wordOnPaint } from '../../../tokens/painted-ground';
import { roleWash } from '../../../tokens/role-paint';
import { muiTypeStyle } from '../../../tokens/mui-type';
import type { UiTheme } from '../../../tokens/theme';
import { BUTTON_ICON_GLYPH_SIZE } from '../Button/Button.metrics';
import { Button, paintFor } from '../Button/Button.native';
import { tooltipHint, tooltipHold, type TooltipHold, type TooltipHoldRuled } from '../../../platform/tooltip-press';
import { renderTextChildren } from '../../../platform/text-children';

interface TriggerProps {
  copy: UploadButtonCopy;
  label: string;
  icon?: React.ReactNode;
  disabled: boolean;
  /** The caller's own `disabled`: an upload does not dim the drop area, as on the web. */
  dimmed: boolean;
  isUploading: boolean;
  describedBy?: string;
  /** The helper or error line, spoken with the control on a device, then what a Tooltip around it says. */
  hint?: string;
  testID?: string;
  style?: StyleProp<ViewStyle>;
  onOpen: () => void;
  /** What a Tooltip around the control opens its hint with. */
  hold: TooltipHold;
}

/**
 * The native `UploadButton`: the web's file button and drop area over the
 * host's own picker (`pickFiles`), with the same rules about what a selection
 * means (`UploadButton.selection`).
 *
 * While a file goes up the control says it is busy and a press does nothing,
 * but in a browser it is not disabled: a control that turns disabled loses the
 * keyboard's focus, and the person would land at the top of the screen.
 */
export const UploadButton = React.forwardRef<View, UploadButtonProps>(function UploadButton(props, ref) {
  const { copy, variant = 'default', label = copy.buttonLabel, disabled = false, helperText, icon, style } = props;
  const { derived, open } = usePickerUpload(props);
  const trigger: TriggerProps = {
    copy,
    label,
    icon,
    disabled: isUnavailable(disabled, derived.isUploading),
    dimmed: disabled,
    isUploading: derived.isUploading,
    describedBy: derived.describedBy,
    hint: [derived.error ?? helperText, tooltipHint(props)].filter(Boolean).join(' ') || undefined,
    testID: resolveTestId(props),
    style,
    onOpen: open,
    hold: tooltipHold(props),
  };
  return (
    <View style={styles.block}>
      {variant === 'dropzone' ? (
        <UploadDropzone ref={ref} {...trigger} />
      ) : (
        <UploadTrigger ref={ref} {...trigger} variant={variant} />
      )}
      <UploadFeedback copy={copy} derived={derived} helperText={helperText} />
    </View>
  );
});

UploadButton.displayName = 'UploadButton';
(UploadButton as TooltipHoldRuled).takesTooltipHold = true;
(UploadButton as InlineLevel).inlineLevel = false;

/**
 * On a device an upload makes the control unavailable, as `disabled`: React
 * Native's `Pressable` overwrites `aria-disabled` with its own `disabled`. Not
 * in a browser, where a disabled button drops the focus.
 */
const isUnavailable = (disabled: boolean, isUploading: boolean): boolean =>
  disabled || (isUploading && Platform.OS !== 'web');

const UploadTrigger = React.forwardRef<View, TriggerProps & { variant: keyof typeof UPLOAD_BUTTON_VARIANT }>(
  function UploadTrigger({ copy, label, icon, disabled, isUploading, describedBy, hint, testID, style, onOpen, hold, variant }, ref) {
    const theme = useUiTheme();
    const look = UPLOAD_BUTTON_VARIANT[variant];
    const ink = disabled
      ? theme.palette.action.disabled
      : (paintFor(theme, look, 'primary', theme.palette.primary, false).label.color as string);
    return (
      <Button
        ref={ref}
        variant={look}
        disabled={disabled}
        onPress={onOpen}
        {...hold}
        icon={icon || <Icon glyph={AttachFileOutlined} size={BUTTON_ICON_GLYPH_SIZE} color={ink} />}
        testID={testID}
        accessibilityHint={hint}
        style={[styles.trigger, isUploading && !disabled ? styles.dimmed : null, style]}
        aria-busy={isUploading}
        {...webAria({ 'aria-describedby': describedBy })}
      >
        {isUploading ? copy.uploading : label}
      </Button>
    );
  },
);

/** The large pressable area. There is no drag on a device, so it opens the picker like the button. */
const UploadDropzone = React.forwardRef<View, TriggerProps>(function UploadDropzone(
  { copy, label, icon, disabled, dimmed, isUploading, describedBy, hint, testID, style, onOpen, hold },
  ref,
) {
  const theme = useUiTheme();
  const { focused, handlers } = useFocusRing();
  return (
    <Pressable
      ref={ref}
      role="button"
      aria-label={copy.dropzoneRole(label)}
      accessibilityHint={hint}
      disabled={disabled}
      onPress={onOpen}
      {...hold}
      testID={testID}
      {...handlers}
      aria-busy={isUploading}
      {...webAria({ 'aria-describedby': describedBy })}
      style={({ pressed }) => [
        dropzoneStyle(theme, { pressed: pressed && !isUploading, focused }),
        style,
      ]}
    >
      {({ pressed }) => {
        // The wash of a pressed area is another ground, and one ink may not read on both.
        const word = (ink: 'primary' | 'secondary'): string => wordOnPaint(theme, theme.palette.text[ink], pressed && !isUploading ? [pressedWash(theme)] : []);
        return (
          <>
            <View style={dimmed ? styles.dimmed : null}>
              {icon ? renderTextChildren(icon, { color: word('primary') }) : <Icon glyph={CloudUploadOutlined} size={UPLOAD_DROPZONE.iconSize} color={word('secondary')} />}
            </View>
            <RNText
              style={[
                muiTypeStyle(theme, 'body1'),
                styles.centred,
                {
                  color: word(dimmed ? 'secondary' : 'primary'),
                  marginTop: theme.spacing(UPLOAD_DROPZONE.iconGapUnits),
                  marginBottom: theme.spacing(UPLOAD_DROPZONE.labelGapUnits),
                },
              ]}
            >
              {label}
            </RNText>
            <RNText style={[muiTypeStyle(theme, 'body2'), styles.centred, { color: word('secondary') }]}>
              {copy.dropzoneHint}
            </RNText>
          </>
        );
      }}
    </Pressable>
  );
});

const pressedWash = (theme: UiTheme): string => roleWash(theme.palette.primary, UPLOAD_TINT.hover);

/** Pressed takes the web's hover paint: a finger has no hover. */
const dropzoneStyle = (theme: UiTheme, state: { pressed: boolean; focused: boolean }): ViewStyle => ({
  alignItems: 'center',
  borderWidth: UPLOAD_DROPZONE.borderWidth,
  borderStyle: 'dashed',
  borderColor: state.pressed ? markedEdge(theme, theme.palette.primary, [pressedWash(theme)]) : theme.palette.divider,
  borderRadius: theme.radius.md * UPLOAD_DROPZONE.radiusFactor,
  padding: theme.spacing(UPLOAD_DROPZONE.paddingUnits),
  backgroundColor: state.pressed ? pressedWash(theme) : 'transparent',
  outlineStyle: 'solid',
  outlineWidth: state.focused ? 2 : 0,
  outlineColor: markedEdge(theme, theme.palette.primary),
});

const styles = StyleSheet.create({
  block: { minWidth: 0 },
  /** A label longer than the screen is cut on its one line, not pushed past the edge. */
  trigger: { maxWidth: '100%' },
  dimmed: { opacity: UPLOAD_DROPZONE.disabledOpacity },
  centred: { textAlign: 'center' },
});
