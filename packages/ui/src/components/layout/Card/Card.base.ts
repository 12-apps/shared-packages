import type * as React from 'react';

import type { CardAccent, CardAccentSide, CardElement, CardSurface } from './Card.accent';
import type { BoxHalo } from '../Box/box-halo';

export type { CardAccent, CardAccentSide, CardElement, CardSurface } from './Card.accent';

/**
 * THE CONTRACT BOTH `Card` RENDERERS HONOUR — and nothing else.
 *
 * This file imports no MUI and no react-native, on purpose: it ships in BOTH
 * declaration outputs (`dist/types` and `dist/types-native`), and a native
 * consumer has no `@mui/material` to resolve a type import against.
 *
 * Handlers are NOT here. Their names are the same on both sides (`onClick`,
 * `onFocus`, `onBlur`) but their event types are the renderer's own, so each
 * side declares them beside its own extras — except {@link
 * CardBaseProps.onExpandToggle}, whose argument is a boolean rather than an
 * event and is therefore the same type on both.
 */
export type CardVariant = 'elevated' | 'outlined' | 'glass' | 'gradient' | 'neumorphic' | 'section';
export type CardEntranceAnimation =
  | 'fade'
  | 'slide-up'
  | 'slide-down'
  | 'slide-left'
  | 'slide-right'
  | 'zoom'
  | 'grow'
  | 'none';

/** The named radii a card can be cut to. `full` is a percentage, not a length. */
export type CardBorderRadius = 'none' | 'sm' | 'md' | 'lg' | 'xl' | 'full';

export interface CardBaseProps {
  children: React.ReactNode;
  variant?: CardVariant;
  /** Paints the hover/press surface and marks the card as a pointer target. */
  interactive?: boolean;
  glow?: boolean;
  pulse?: boolean;
  borderRadius?: CardBorderRadius;
  /** Dims the card, blocks pointer events and centres a spinner over it. */
  loading?: boolean;
  /**
   * Accepted and ignored on BOTH renderers — reserved, and extracted so they
   * never reach the underlying element as unknown attributes.
   */
  expandable?: boolean;
  expanded?: boolean;
  onExpandToggle?: (expanded: boolean) => void;
  entranceAnimation?: CardEntranceAnimation;
  animationDelay?: number;
  skeleton?: boolean;
  hoverScale?: number;
  /**
   * Draws the accent card instead of the variant's look (`Card.accent.ts`): a
   * divider border, a 4px left edge in this palette colour, no shadow.
   */
  accent?: CardAccent;
  /**
   * Where the accent's colour goes: `start` (default) the 4px start edge,
   * `all` a 2px ring all round with no separate edge. Ignored without `accent`.
   */
  accentSide?: CardAccentSide;
  /**
   * Draws the card's 1px border DASHED, in `text.secondary` (3:1 on the paper,
   * where the divider hairline is not): a card that stands for something not
   * live (a paper-only station, a draft); say that state in the card's text
   * too, as a dashed border reaches no assistive technology. With `accent`,
   * the hairline is dashed and the start edge stays solid; with
   * `accentSide="all"` the ring is dashed in the accent's colour.
   */
  dashed?: boolean;
  /**
   * A ring that stays for as long as the card has it (something on the card
   * waits for a person): `breathingHalo(role)` of `@12-apps/ui/box-extras`, the
   * value `Box`'s `halo` takes. The card's border takes the ring's colour, at
   * its own width, over the variant's and an `accent`'s edge; a card with no
   * border gets none. Say what waits in the card's words too.
   */
  halo?: BoxHalo;
  /** An accent card's ground: `paper` (default) or `transparent`, for one drawn on another card. */
  surface?: CardSurface;
  /**
   * `visible` lets a child paint past the card's edge: a focus ring, a badge
   * on the corner, a bar pinned to the screen. Without it the card clips its
   * children to its corners, except an accent card.
   */
  overflow?: 'visible';
  /** The element the card is on the web (`section`, `li`…); native draws a `View`. */
  as?: CardElement;
  /** The id of the element that names the card (`aria-labelledby`), on both renderers. */
  'aria-labelledby'?: string;
  dataTestId?: string;
  testID?: string;
}

export interface CardHeaderBaseProps {
  title?: React.ReactNode;
  subtitle?: React.ReactNode;
  action?: React.ReactNode;
  avatar?: React.ReactNode;
  /** Custom header content; when given it replaces the title/subtitle layout. */
  children?: React.ReactNode;
  dataTestId?: string;
  testID?: string;
}

export interface CardContentBaseProps {
  children: React.ReactNode;
  dense?: boolean;
  dataTestId?: string;
  testID?: string;
}

export type CardActionsAlignment = 'left' | 'center' | 'right' | 'space-between';

export interface CardActionsBaseProps {
  children: React.ReactNode;
  disableSpacing?: boolean;
  alignment?: CardActionsAlignment;
  dataTestId?: string;
  testID?: string;
}

export interface CardMediaBaseProps {
  /** The image URL. */
  image?: string;
  /** The media's accessible name. */
  title?: string;
  height?: number | string;
  children?: React.ReactNode;
  dataTestId?: string;
  testID?: string;
}
