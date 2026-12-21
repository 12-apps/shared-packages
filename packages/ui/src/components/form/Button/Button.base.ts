import type * as React from 'react';

import type { ColorValue, SizeValue } from '../../../tokens/vocabulary';

/**
 * THE CONTRACT BOTH RENDERERS HONOUR — and nothing else.
 *
 * This file imports no MUI and no react-native, on purpose: it is in BOTH
 * declaration outputs (`dist/types` and `dist/types-native`), and a native
 * consumer has no `@mui/material` to resolve a type import against.
 */
export type ButtonVariant = 'solid' | 'outline' | 'ghost' | 'text' | 'glass' | 'gradient';

/** The label's weight. */
export type ButtonWeight = 'medium' | 'bold';

/**
 * The contract both renderers honour. Handlers are NOT here: their names are
 * the same on both sides (`onClick`, `onFocus`, `onBlur`) but their event types
 * are the renderer's own, so each side declares them beside its own extras.
 */
export interface ButtonBaseProps {
  /**
   * The variant of the button
   */
  variant?: ButtonVariant;

  /**
   * The color of the button
   */
  color?: ColorValue;

  /**
   * The size of the button
   */
  size?: SizeValue;

  /**
   * Whether the button is in loading state
   */
  loading?: boolean;

  /**
   * Icon to display in the button
   */
  icon?: React.ReactNode;

  /**
   * Position of the icon
   */
  iconPosition?: 'left' | 'right';

  /**
   * Whether the button should have a glow effect
   */
  glow?: boolean;

  /**
   * Whether the button should have a pulse animation
   */
  pulse?: boolean;

  /**
   * Whether to show ripple effect on click
   */
  ripple?: boolean;

  /**
   * Whether the button is in active state
   */
  active?: boolean;

  disabled?: boolean;

  /**
   * A press leaves the keyboard focus where it was. On the web the button
   * cancels its `mousedown`'s default — the step that moves focus onto it —
   * so the field the person (or a card reader typing into it) was writing in
   * keeps the caret, while the click still fires and Tab and Enter still reach
   * the button as before. On native it does nothing: a press on a device does
   * not take the focus from a text input (see `NATIVE-NOTES.md`).
   */
  keepFocus?: boolean;

  /**
   * Underlines the label, keeping the button's own label type — its weight,
   * letter-spacing, line-height and ink — so a text action ("Desfazer") can
   * stay a plain string, which is also its accessible name. The line is drawn
   * in the label's ink, so it greys with a disabled button; while loading the
   * spinner stands over the label as usual. Web: `text-decoration: underline`,
   * hover included; native: `textDecorationLine: 'underline'` on the label.
   */
  underline?: boolean;

  /**
   * The label's weight: `medium` (the default, 500) or `bold`, the theme's
   * bold (MUI's `typography.fontWeightBold`, 700). For the one action a block
   * exists for, drawn heavier than the actions around it.
   */
  weight?: ButtonWeight;

  /**
   * A floor under the button's height, in design px: `40` keeps a 40px touch
   * target where a compact density or a host theme would draw the size
   * shorter. It never lowers the size's own height.
   */
  minTapHeight?: number;

  /**
   * `variant="text"` only (any other variant ignores it): the button closes a
   * sentence instead of standing beside it. With a mouse on a window from `md`
   * up it sits in the line — no padding, no minimum size, on the text's
   * baseline — and `minTapHeight` does not apply. Below `md`, or on a coarse
   * pointer, it takes a line of its own under the sentence, 40px high (or
   * `minTapHeight`, when that is larger). A device is always touched, so on
   * native it is always that line. As wide as its label either way:
   * `fullWidth` does not apply.
   */
  inline?: boolean;

  children?: React.ReactNode;

  /**
   * Test ID for testing purposes
   */
  dataTestId?: string;

  testID?: string;
}
