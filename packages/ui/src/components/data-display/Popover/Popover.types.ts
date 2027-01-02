import type { PopoverProps as MuiPopoverProps } from '@mui/material/Popover/index.js';

import type { PopoverBaseProps } from './Popover.base';

export type {
  PopoverBaseProps,
  PopoverCorner,
  PopoverPaperLength,
  PopoverPaperStyle,
  PopoverPlaceProps,
  PopoverVariant,
} from './Popover.base';

export interface PopoverProps extends Omit<MuiPopoverProps, 'variant' | keyof PopoverBaseProps>, PopoverBaseProps {
  /**
   * Whether the popover should have a glow effect
   */
  glow?: boolean;

  /**
   * Whether the popover should have a pulse animation
   */
  pulse?: boolean;

  /**
   * Whether to show an arrow pointing to the anchor
   */
  arrow?: boolean;

  /**
   * A notice rather than a dialog: no backdrop, no focus trap, the pointer goes
   * through it to what is under, and assistive technology does not see it. It
   * reads the anchor props, `maxWidth`, `variant`, `paperStyle`, `PaperProps`,
   * `keepMounted`, `container`, `disablePortal`, `sx`, `className`, `style`,
   * `id` and any `data-*`; what is about being modal (`onClose`, the backdrop,
   * the transition) means nothing here and is ignored. `anchorReference="none"`
   * is not supported here: a notice is held to `anchorEl` or `anchorPosition`.
   */
  nonModal?: boolean;
}
