import type { GestureResponderEvent, PressableProps, StyleProp, ViewProps, ViewStyle } from 'react-native';

import type {
  AccordionActionsBaseProps,
  AccordionBaseProps,
  AccordionDetailsBaseProps,
  AccordionSummaryBaseProps,
} from './Accordion.base';
import type { TestIdProps } from '../../../platform/test-id';

export type { AccordionVariant } from './Accordion.base';

/** Everything a native part takes on top of its shared contract. */
type NativePartProps<Base, Host = ViewProps> = Base &
  TestIdProps &
  Omit<Host, keyof Base | keyof TestIdProps | 'style'> & { style?: StyleProp<ViewStyle> };

/**
 * The native `Accordion`. What only MUI has (`sx`, `slots`, `slotProps`,
 * `TransitionProps`, `square`) is not here; `style` places the panel.
 */
export type AccordionProps = NativePartProps<AccordionBaseProps> & {
  /** Fired by a press on the summary, with the state being asked for. */
  onChange?: (event: GestureResponderEvent, expanded: boolean) => void;
};

/**
 * The header. As on the web, its `id` names the region and its `aria-controls`
 * is the region's own id.
 */
export type AccordionSummaryProps = NativePartProps<AccordionSummaryBaseProps, PressableProps> & {
  'aria-controls'?: string;
};

export type AccordionDetailsProps = NativePartProps<AccordionDetailsBaseProps>;

export type AccordionActionsProps = NativePartProps<AccordionActionsBaseProps>;
