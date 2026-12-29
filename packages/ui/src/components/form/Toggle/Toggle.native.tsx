import * as React from 'react';
import { Pressable, View, type GestureResponderEvent, type LayoutChangeEvent, type ViewProps } from 'react-native';

import { toggleFrame, toggleLabel, togglePaint } from './Toggle.look.native';
import { isChosenFill, TOGGLE_ICON_GAP_PX, TOGGLE_TOUCH_PX } from './Toggle.metrics';
import type { ToggleProps } from './Toggle.types.native';
import { webAria } from '../../../platform/aria';
import { useControlPress, type PressOperated, type TakesControlPress } from '../../../platform/control-press';
import type { InlineLevel } from '../../../platform/inline-level';
import { renderTextChildren } from '../../../platform/text-children';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { fieldHeightPx } from '../../../tokens/field-height.core';
import type { NoPressRuled } from '../../../platform/takes-no-press';
import { OnPage } from '../../../platform/on-page.native';
import { tooltipHint, type TooltipHold, type TooltipHoldRuled } from '../../../platform/tooltip-press';

/** How far past its drawn edge a side of `drawn` px reaches so the press area is 44px. */
const reach = (drawn: number): number => Math.max(0, (TOGGLE_TOUCH_PX - drawn) / 2);

/** The press area of a toggle drawn `height` tall and, once laid out, `width` wide. */
function useTouchArea(height: number) {
  const [width, setWidth] = React.useState(TOGGLE_TOUCH_PX);
  const onLayout = (event: LayoutChangeEvent): void => setWidth(event.nativeEvent.layout.width);
  const hitSlop = { top: reach(height), bottom: reach(height), left: reach(width), right: reach(width) };
  return { hitSlop, onLayout };
}

/** The icon inks itself as the label does, as the web's inherits the button's colour. */
function inked(icon: React.ReactNode, ink: string): React.ReactNode {
  if (!React.isValidElement<{ color?: string }>(icon)) return icon;
  return React.cloneElement(icon, { color: icon.props.color ?? ink });
}

/** The caller's id under any of the web's spellings; a raw `data-testid` wins over `dataTestId`, as on the web. */
function testIds(props: ToggleProps): { button?: string; icon?: string } {
  return {
    button: props.testID ?? props['data-testid'] ?? props.dataTestId,
    icon: props.dataTestId ? `${props.dataTestId}-icon` : undefined,
  };
}

/** What a press reports, in the web's order: `onClick`, then `onChange` unless that prevented it. */
function pressHandler({ value, onClick, onChange }: ToggleProps): (event: GestureResponderEvent) => void {
  return (event) => {
    const reported = value as string | number;
    onClick?.(event, reported);
    if (event.defaultPrevented) return;
    onChange?.(event, reported);
  };
}

/**
 * The native `Toggle`: a `Pressable` button that says whether it is pressed.
 * `glow`, `glass` and `gradient` draw the plain look; `loading`, `ripple` and
 * `pulse` are read on neither renderer (see `NATIVE-NOTES.md`).
 */
export const Toggle = React.forwardRef<View, ToggleProps>(function Toggle(props, ref) {
  const { variant = 'default', color = 'primary', size = 'md', icon, children, selected, disabled = false, fullWidth = false } = props;
  const theme = useUiTheme();
  const paint = togglePaint(theme, { variant, color, disabled, selected: Boolean(selected) });
  const touch = useTouchArea(fieldHeightPx(theme.fieldHeight, size));
  const ids = testIds(props);
  const press = pressHandler(props);
  // A trigger writes these two on the toggle it is given.
  const { controlPress, 'aria-expanded': expanded } = props as TakesControlPress & Pick<ViewProps, 'aria-expanded'>;
  useControlPress(controlPress, press);
  // A `Tooltip` writes these two on the toggle it is given.
  const { onPressIn, onLongPress } = props as TooltipHold;

  return (
    <Pressable
      ref={ref}
      testID={ids.button}
      role="button"
      // `aria-pressed` is what a browser announces; React Native ignores it and reads `selected`.
      aria-pressed={selected}
      accessibilityState={{ selected }}
      aria-label={props['aria-label']}
      aria-expanded={expanded}
      {...webAria({ 'aria-describedby': props['aria-describedby'] })}
      aria-disabled={disabled}
      disabled={disabled}
      onPress={press}
      onPressIn={onPressIn}
      onLongPress={onLongPress}
      accessibilityHint={tooltipHint(props)}
      onFocus={props.onFocus}
      onBlur={props.onBlur}
      hitSlop={touch.hitSlop}
      onLayout={touch.onLayout}
      style={[toggleFrame(theme, size, fullWidth), paint.frame, props.style]}
    >
      <OnPage veil fill={isChosenFill(selected, variant)}>
        {icon ? (
          <View testID={ids.icon} style={{ marginRight: children ? TOGGLE_ICON_GAP_PX : 0 }}>
            {/* React Native draws no string or number outside a `Text`. */}
            {renderTextChildren(inked(icon, paint.ink), toggleLabel(theme, size, paint.ink))}
          </View>
        ) : null}
        {renderTextChildren(children, toggleLabel(theme, size, paint.ink))}
      </OnPage>
    </Pressable>
  );
});

(Toggle as NoPressRuled<ToggleProps>).readsWhenOffAs = ({ selected }) => (selected === undefined ? {} : { 'aria-selected': selected });
(Toggle as PressOperated).changesByPress = true;
(Toggle as TooltipHoldRuled).takesTooltipHold = true;
Toggle.displayName = 'Toggle';
(Toggle as InlineLevel).inlineLevel = true;
