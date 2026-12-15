import type * as React from 'react';

import type { ButtonVariant } from '../../form/Button/Button.base';
import type { ColorValue } from '../../../tokens/vocabulary';

/** One of the footer's other actions, drawn as a 48px button before the submit. */
export interface PanelAction {
  label: React.ReactNode;
  onClick: () => void;
  /** Default `outline`. */
  variant?: ButtonVariant;
  /** Default `neutral`. */
  color?: ColorValue;
  disabled?: boolean;
  dataTestId?: string;
}

/** The footer's primary action: the panel's submit. */
export interface PanelSubmit {
  label: React.ReactNode;
  disabled?: boolean;
  loading?: boolean;
  dataTestId?: string;
}

/**
 * The contract both renderers honour: a framed card that never outgrows its
 * container — a header (title, and a hint the narrow frame drops), a body that
 * scrolls inside it, an optional fixed band under the body, and a footer of
 * actions that stays on screen. Below `narrowBelow` px of its OWN width the
 * footer stacks its buttons full width, the submit on top.
 */
export interface PanelBaseProps {
  /** The panel's heading, usually a `Heading`; it names the panel (`aria-labelledby`). */
  title: React.ReactNode;
  /** One line under the title; not drawn in the narrow frame. */
  hint?: React.ReactNode;
  /** The body: it scrolls inside the panel when the panel is held shorter than it. */
  children?: React.ReactNode;
  /** A band under the body that does not scroll (a field that must stay in view). */
  aside?: React.ReactNode;
  /** The footer's other actions, before the submit (a "Back"). */
  actions?: readonly PanelAction[];
  /** The footer's primary action. It runs `onSubmit` (disabled without one); on the web it is the form's submit, so Enter in a field runs it too. */
  submit?: PanelSubmit;
  /** What the submit does. With it, the web panel is a `form`. */
  onSubmit?: () => void;
  /** The widest the panel gets, in px. Default 620. */
  maxWidth?: number;
  /** Below this many px of the panel's own width the frame is narrow. Default 480. */
  narrowBelow?: number;
  /** Root test id; `-hint`, `-body`, `-aside`, `-footer`, `-submit` and `-action-<i>` derive from it. */
  dataTestId?: string;
}

/** `${base}-${suffix}`, or nothing when the caller gave no id. */
export const panelPart = (base: string | undefined, suffix: string): string | undefined =>
  base === undefined ? undefined : `${base}-${suffix}`;
