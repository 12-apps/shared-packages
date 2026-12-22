import type * as React from 'react';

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
  disabled?: boolean;
  dataTestId?: string;
}
