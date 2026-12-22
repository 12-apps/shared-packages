import type { ReactNode } from 'react';

import type { SizeValue } from '../../../tokens/vocabulary';

/**
 * THE CONTRACT BOTH `Modal` RENDERERS HONOUR — and nothing else.
 *
 * No MUI and no react-native here, on purpose: this file ships in BOTH
 * declaration outputs, and a native consumer has no `@mui/material` to resolve
 * a type import against. `Modal.types.ts` builds the web props on it (MUI's
 * `Modal` props), `Modal.types.native.ts` the native ones (React Native's).
 *
 * `onClose` takes no event on either side: `Modal.tsx` drops MUI's reason
 * argument before it reaches the caller.
 */
export type ModalVariant = 'center' | 'top' | 'bottom' | 'glass';
export type ModalSize = SizeValue;
export type ModalBorderRadius = 'none' | 'sm' | 'md' | 'lg' | 'xl';

export interface ModalBaseProps {
  open: boolean;
  children: ReactNode;
  /** `glass` is the centred panel with the glass surface, as the `glass` flag. */
  variant?: ModalVariant;
  size?: ModalSize;
  /**
   * Ignored by BOTH renderers today: `false` hands MUI's `Modal` an undefined
   * `BackdropComponent`, which falls back to MUI's own backdrop with the same
   * scrim. See `NATIVE-NOTES.md`.
   */
  backdrop?: boolean;
  /** Refuses to close on a backdrop press or Escape (Android's Back on native). */
  persistent?: boolean;
  glass?: boolean;
  gradient?: boolean;
  glow?: boolean;
  pulse?: boolean;
  borderRadius?: ModalBorderRadius;
  onClose?: () => void;
  dataTestId?: string;
}

export interface ModalContentBaseProps {
  children: ReactNode;
  /** A number is spacing units (`theme.spacing(n)`); a string is a CSS length. Default 3. */
  padding?: number | string;
  dataTestId?: string;
}

/** The defaults both renderers fill in for a prop the caller left `undefined`. */
export const MODAL_DEFAULTS = {
  variant: 'center',
  size: 'md',
  backdrop: true,
  persistent: false,
  glass: false,
  gradient: false,
  glow: false,
  pulse: false,
  borderRadius: 'lg',
} as const satisfies Partial<ModalBaseProps>;

/** The glass variant is the glass flag by another name, so either turns it on. */
export const isGlassModal = (variant: ModalVariant, glass: boolean): boolean =>
  glass || variant === 'glass';
