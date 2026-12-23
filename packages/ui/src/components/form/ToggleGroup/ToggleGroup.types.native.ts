import type { GestureResponderEvent, StyleProp, ViewStyle } from 'react-native';

import type { ToggleGroupBaseProps } from './ToggleGroup.base';

export type { ToggleGroupBaseProps, ToggleGroupLook, ToggleGroupTone, ToggleLabelWeight, ToggleOption } from './ToggleGroup.base';

/**
 * The native `ToggleGroup`: the shared contract. `onChange` keeps the web's
 * name and shape — `(event, next)`, with `next` the chosen value (`null` for a
 * tap on the chosen one of a `single`/`exclusive` group, as MUI reports it), or
 * the chosen values of a `multiple` one. `style` reaches the frame.
 */
export interface ToggleGroupProps extends ToggleGroupBaseProps {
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
}
