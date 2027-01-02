import type { RefObject } from 'react';

import type { PopoverBaseProps, PopoverCorner } from './Popover.base';
import type { Focusable } from '../../utility/TopLayer/TopLayer.base';
import type { MeasurableNode } from '../../../platform/use-anchored-panel.native';

export type {
  PopoverBaseProps,
  PopoverCorner,
  PopoverPaperLength,
  PopoverPaperStyle,
  PopoverPlaceProps,
  PopoverVariant,
} from './Popover.base';

interface PopoverCommonProps extends PopoverBaseProps {
  /**
   * The mounted host view the paper stands by: a ref's `current`, or a press
   * event's `currentTarget`. It is measured with `measureInWindow`; without one
   * the paper opens in the window's corner.
   */
  anchorEl?: MeasurableNode | null;
  /** The point of the anchor the paper hangs from. Default top left. */
  anchorOrigin?: PopoverCorner;
  /** The point of the paper that lands there. Default top left. */
  transformOrigin?: PopoverCorner;
  testID?: string;
  'data-testid'?: string;
}

interface ModalPopoverProps extends PopoverCommonProps {
  nonModal?: false;
  /** A tap outside, or Android's Back. */
  onClose?: () => void;
  /** The accessible name of the paper. */
  'aria-label'?: string;
  /** What takes the keyboard's focus once the popover is shown, instead of the first control in it. */
  initialFocusRef?: RefObject<Focusable | null>;
  keepMounted?: never;
}

interface NonModalPopoverProps extends PopoverCommonProps {
  /**
   * A notice rather than a dialog: no backdrop, no focus trap, every touch goes
   * through it to what is under, and assistive technology does not see it.
   */
  nonModal: true;
  /** Keep the children mounted while it is closed. */
  keepMounted?: boolean;
  onClose?: never;
  'aria-label'?: never;
  initialFocusRef?: never;
}

export type PopoverProps = ModalPopoverProps | NonModalPopoverProps;
