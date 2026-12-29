import type { Ref } from 'react';
import type { StyleProp, ViewProps, ViewStyle } from 'react-native';

import type { SelectBaseProps, SelectListProps, SelectOption, SelectValue } from './Select.base';
import type { Focusable } from '../../utility/TopLayer/TopLayer.base';

export type { SelectBaseProps, SelectListProps, SelectOption, SelectValue, SelectVariant } from './Select.base';

/**
 * The change a native `Select` reports.
 *
 * Shaped as `{ target: { value } }` on purpose: that is what MUI's
 * `SelectChangeEvent` gives the 40-odd `onChange={(e) => set(e.target.value)}`
 * handlers in the origin apps, and a screen shared between the renderers
 * should not have to read the value out of two different places. The chosen
 * option arrives as the second argument, where MUI passes the menu item.
 */
export interface SelectChangeEvent {
  target: { value: SelectValue; name?: string };
}

/** The native `Select`: the shared contract, plus a `View`'s own props. */
export type SelectProps = SelectBaseProps &
  Omit<ViewProps, keyof SelectBaseProps | 'style'> & {
    value?: SelectValue;
    defaultValue?: SelectValue;
    onChange?: (event: SelectChangeEvent, option: SelectOption) => void;
    /** Fired when the option list opens and closes, as MUI's `Select` does. */
    onOpen?: () => void;
    onClose?: () => void;
    /**
     * Focuses the trigger, by the name MUI's `Select` gives it: the component's
     * own `ref` is the root View. A disabled control does not take the focus.
     */
    inputRef?: Ref<Focusable>;
    /**
     * Ids of what describes the control, after the helper text's own. Read in a
     * browser only: a device has no such link, so pass `accessibilityHint` there.
     */
    'aria-describedby'?: string;
    style?: StyleProp<ViewStyle>;
  };

/** The change of a `multiple` one: every chosen value, in the order they were chosen. */
export interface MultiSelectChangeEvent {
  target: { value: SelectValue[]; name?: string };
}

/** What both kinds of `MenuSelect` take: `Select`'s, less the two that only the web's search box reads. */
type MenuSelectCommonProps = Omit<
  SelectProps,
  'searchable' | 'noOptionsText' | 'value' | 'defaultValue' | 'onChange'
> &
  SelectListProps & {
    /** With `renderValue`, ask it for the field's words when nothing is chosen too. */
    displayEmpty?: boolean;
  };

/** One option at a time, the default. */
export type SingleMenuSelectProps = MenuSelectCommonProps &
  Pick<SelectProps, 'value' | 'defaultValue' | 'onChange'> & {
    multiple?: false;
    /** The closed field's words, in place of the chosen option's label. */
    renderValue?: (value: SelectValue) => string;
  };

/** Any number of options: the list stays open while they are chosen. */
export type MultiMenuSelectProps = MenuSelectCommonProps & {
  multiple: true;
  value?: readonly SelectValue[];
  defaultValue?: readonly SelectValue[];
  onChange?: (event: MultiSelectChangeEvent, option: SelectOption) => void;
  /** The closed field's words, in place of the chosen options' labels. */
  renderValue?: (value: SelectValue[]) => string;
};

export type MenuSelectProps = SingleMenuSelectProps | MultiMenuSelectProps;
