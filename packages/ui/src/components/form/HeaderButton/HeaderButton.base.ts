import type * as React from 'react';

/** The breakpoints a header button may collapse below. */
export type HeaderButtonBreakpoint = 'sm' | 'md' | 'lg';

/**
 * The part of the contract both renderers read. `variant`, `color` and
 * `onClick` keep MUI's words and are typed by each side: the web's from MUI,
 * native's in `HeaderButton.types.native.ts`.
 */
export interface HeaderButtonBaseProps {
  /** The label: beside the icon on wide screens, hidden below the breakpoint. It is the button's name. */
  text: React.ReactNode;
  /** Leading icon or image, always visible. */
  icon: React.ReactNode;
  /** Optional trailing icon (e.g. a dropdown chevron) — always visible. */
  endIcon?: React.ReactNode;
  /** Width below which the button collapses to icon-only. @default 'md' */
  collapseBelow?: HeaderButtonBreakpoint;
  'aria-haspopup'?: React.AriaAttributes['aria-haspopup'];
  'aria-expanded'?: boolean;
  disabled?: boolean;
  dataTestId?: string;
}
