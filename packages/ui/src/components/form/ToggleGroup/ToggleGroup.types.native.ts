import type { Ref } from 'react';
import type { GestureResponderEvent, StyleProp, TextStyle, ViewStyle } from 'react-native';

import type { ToggleGroupBaseProps } from './ToggleGroup.base';
import type { UiPaletteColor, UiTheme } from '../../../tokens/theme';
import type { Focusable } from '../../utility/TopLayer/TopLayer.base';

export type { ToggleGroupBaseProps, ToggleGroupLook, ToggleGroupTone, ToggleLabelWeight, ToggleOption } from './ToggleGroup.base';

/** The parts of a grouped paint a tint reads and rewrites. */
export interface TintablePaint {
  part: (chosen: boolean, disabled: boolean, first: boolean, previousChosen: boolean) => ViewStyle;
  label: (chosen: boolean, disabled: boolean) => TextStyle;
  /** The box of the icon and the label: a tint keeps it inside its part, so the label folds there. */
  content?: ViewStyle;
}

/** `tinted` (`@12-apps/ui/toggle-group-extras`): pass it to `selection` as it is. */
export type ToggleGroupTint = <P extends TintablePaint>(paint: P, theme: UiTheme, fill: UiPaletteColor) => P;

/**
 * The native `ToggleGroup`: the shared contract. `onChange` keeps the web's
 * name and shape — `(event, next)`, with `next` the chosen value (`null` for a
 * tap on the chosen one of a `single`/`exclusive` group, as MUI reports it), or
 * the chosen values of a `multiple` one. `style` reaches the frame.
 */
export interface ToggleGroupProps extends ToggleGroupBaseProps<ToggleGroupTint> {
  onChange?: (event: GestureResponderEvent, next: string | string[] | null) => void;
  style?: StyleProp<ViewStyle>;
  testID?: string;
  /** The web spelling of the group's test id, which the shared stories pass straight through. */
  'data-testid'?: string;
  /** The group holds a refused choice. A browser reads it; a device has no such state. */
  'aria-invalid'?: boolean;
  /** Ids of the text that describes the group (its error or helper). A browser reads it; a device has no ids to follow. */
  'aria-describedby'?: string;
  /** The description a device speaks after each option (the error, or the helper text), in place of `aria-describedby`. */
  accessibilityHint?: string;
  /**
   * Focuses the chosen option, or the first that is on when the chosen one is
   * off or there is none. A group that is all off does not take the focus.
   */
  inputRef?: Ref<Focusable>;
}
