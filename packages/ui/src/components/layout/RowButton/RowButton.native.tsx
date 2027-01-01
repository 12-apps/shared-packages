import * as React from 'react';
import { Pressable, StyleSheet, View, type ViewStyle } from 'react-native';

import { useUnnamedRowWarning } from './RowButton.name';
import { rowSelected, rowState } from './RowButton.state';
import type { RowButtonProps } from './RowButton.types.native';
import type { InlineLevel } from '../../../platform/inline-level';
import { resolveTestId } from '../../../platform/test-id';
import { UiThemeContext } from '../../../provider/ui-theme-context';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import type { UiTheme } from '../../../tokens/theme';
import { hoverUnderWords } from '../../../tokens/words-on-fill';
import { contentTheme } from '../Box/box-colors';
import { nativeBoxLayout, resolveBoxLayout, splitBoxProps } from '../Box/box-layout';
import { OptionPressable, OptionSlotContext } from '../ChoiceRow/option-slot.native';
import type { NoPressRuled } from '../../../platform/takes-no-press';
import type { TooltipHold } from '../../../platform/tooltip-press';

/** The wash over a row while a finger is down: the web's hover ground (`painted` where the row has its own), none while disabled or `plain`. */
export function rowPressWash(theme: UiTheme, down: boolean, disabled: boolean | undefined, plain: boolean | undefined, painted = theme.palette.action.hover): ViewStyle | null {
  return down && !disabled && !plain ? { backgroundColor: painted } : null;
}

/**
 * The native `RowButton`: a `Pressable` laid out with `Box`'s resolver, the
 * hover wash drawn while pressed (a touch screen has no hover). With no
 * `aria-label` the pressable is named by its content, as React Native names
 * any accessible view.
 */
export const RowButton: React.FC<RowButtonProps> = ({ onClick, disabled, current, pressed, role, checked, plain, cover, hover, children, 'aria-label': label, ...props }) => {
  const theme = useUiTheme();
  useUnnamedRowWarning(label, children);
  const { layout } = splitBoxProps(props);
  const box = resolveBoxLayout(layout, theme);
  const resolved = nativeBoxLayout(box);
  // The words stand on the row's own ground, as in a `Box` of the same `bg`.
  const inside = contentTheme(theme, layout, box.backgroundColor);
  const { onPressIn, onLongPress } = props as TooltipHold;
  const button = {
    role: 'button',
    'aria-label': label,
    // React Native reads no `aria-pressed` (react-native-web writes it for the browser): a device
    // announces the toggle's state, and the current row, from `aria-selected` (accessibilityState.selected).
    // A radio takes the role over the button's, and its state is `aria-checked` (accessibilityState.checked).
    ...rowState({ role, checked, pressed }),
    'aria-selected': rowSelected({ role, current, pressed }),
    'aria-disabled': disabled ? true : undefined,
    disabled,
    onPress: onClick,
    onPressIn,
    onLongPress,
    testID: resolveTestId(layout),
  } as const;
  const washed = (down: boolean, painted?: string) => rowPressWash(theme, down, disabled, plain || hover === 'ink', painted);
  // What a row holds is its content, never an option of its own.
  const content = (
    <UiThemeContext.Provider value={inside}>
      <OptionSlotContext.Provider value={null}>{children}</OptionSlotContext.Provider>
    </UiThemeContext.Provider>
  );
  if (cover) {
    const over = ({ pressed: down }: { pressed: boolean }) => [styles.cover, washed(down)];
    if (label?.trim()) {
      return (
        <>
          <View style={resolved as ViewStyle}>{content}</View>
          <Pressable {...button} style={over} />
        </>
      );
    }
    return (
      <>
        <Pressable {...button} style={resolved as ViewStyle}>{content}</Pressable>
        <Pressable {...HIT_AREA} disabled={disabled} onPress={onClick} onPressIn={onPressIn} onLongPress={onLongPress} style={over} />
      </>
    );
  }
  return (
    <OptionPressable copy={children} {...button} style={({ pressed: down }) => [resolved as ViewStyle, washed(down, hoverUnderWords(theme, inside, box.backgroundColor))]}>
      {content}
    </OptionPressable>
  );
};

/** Over everything the card draws, words after the row included: a device hands a touch to the view on top. */
const styles = StyleSheet.create({ cover: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, zIndex: 1 } });

/** The stretched press of a `cover` row named by its words: the row is the button, this is only where a finger lands. */
const HIT_AREA = { accessible: false, focusable: false, tabIndex: -1, 'aria-hidden': true, importantForAccessibility: 'no-hide-descendants' } as const;

/** As the row itself says it: a radio's role and state, the current row, else the toggle's state. */
(RowButton as NoPressRuled<RowButtonProps>).readsWhenOffAs = ({ role, checked, current, pressed }) => {
  const selected = rowSelected({ role, current, pressed });
  return {
    ...(role === 'radio' ? rowState({ role, checked }) : {}),
    ...(selected === undefined ? {} : { 'aria-selected': selected }),
  };
};
(RowButton as InlineLevel).inlineLevel = false;
