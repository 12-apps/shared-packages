import type { ReactNode } from 'react';

import type { ColorValue, SizeValue } from '../../../tokens/vocabulary';

/**
 * THE CONTRACT BOTH RENDERERS HONOUR — no MUI and no react-native here, so it
 * ships in both declaration outputs (see `Input.base.ts`). `onChange` is not
 * here: its name is the same on both sides, its event is each renderer's own.
 */
export interface ToggleOption {
  value: string;
  label: string;
  icon?: ReactNode;
  disabled?: boolean;
  /**
   * The part's accessible name when its label alone says too little ("2" →
   * "a cada 2 semanas"). The label is still what is drawn.
   */
  ariaLabel?: string;
}

/**
 * How the parts are drawn.
 *
 * - `'grouped'` (default): each option its own rounded field, a gap between.
 * - `'segmented'`: equal parts across ONE field border, joined by a hairline,
 *   each label on one line — the segmented control (ADR 0190, L-seg).
 * - `'fit'`: the segmented frame with parts sized to their labels, at least
 *   40px square; a long label wraps inside its part (FUT-5017, `.pseg`).
 * - `'framed'`: the grouped parts inside one hairline frame on the paper
 *   surface, equal and on one line; the chosen part keeps its fill under the
 *   pointer and the others take the theme's `action.hover` (FUT-7256). `tone`,
 *   `groupHeight` and `glass` do not apply. `frame`, `iconPosition`,
 *   `selection="inverse"` and `partMinWidth="content"` are this look's alone.
 */
export type ToggleGroupLook = 'grouped' | 'segmented' | 'fit' | 'framed';

/**
 * The ground a `segmented` or `fit` control is drawn on.
 *
 * - `'surface'` (default): the paper surface and the divider line; a part
 *   lightens under the pointer; a label may take a second line.
 * - `'field'`: a field's own ground (white by day) and the field hairline; a
 *   part keeps its ground under the pointer, labels stay on one line, and the
 *   line beside the chosen part takes its fill. For a control among fields.
 */
export type ToggleGroupTone = 'surface' | 'field';

/** A grouped part's label weight: `Text`'s words for 400, 500, 600 and 700. */
export type ToggleLabelWeight = 'regular' | 'medium' | 'semibold' | 'bold';

export interface ToggleGroupBaseProps<Tint = never> {
  /** `single` and `exclusive` choose one option; `multiple` toggles each. */
  variant?: 'single' | 'multiple' | 'exclusive';
  color?: ColorValue;
  size?: SizeValue;
  options: ToggleOption[];
  /** The chosen value (`single`/`exclusive`) or values (`multiple`); null for none. */
  value?: string | string[] | null;
  /**
   * How the CHOSEN option is drawn (FUT-4063): filled with `color`, `quiet`
   * (neutral), or `inverse`: the body ink as its ground and the page ground as
   * its ink (FUT-9158). `inverse` is the `framed` look's; another look draws it as `fill`.
   * `tinted`, a value from `@12-apps/ui/toggle-group-extras`, is the grouped
   * look's: every option outlined on the paper, the chosen one in a wash of
   * `color`, its line and its dark ink. Another look draws it as `fill`.
   */
  selection?: 'fill' | 'quiet' | 'inverse' | Tint;
  /** How the parts are drawn (see {@link ToggleGroupLook}). */
  look?: ToggleGroupLook;
  /** The ground of a `segmented` or `fit` control (see {@link ToggleGroupTone}). */
  tone?: ToggleGroupTone;
  /**
   * Span the row. `segmented` and `framed` controls do by default; `false` makes
   * one as wide as its parts, still equal parts. A `grouped` one does only when asked,
   * its options then sharing the row.
   */
  fullWidth?: boolean;
  /**
   * A `segmented` or `fit` part's least width, in design px. `'content'` is the
   * `framed` look's: equal parts that are never narrower than the widest
   * label, in a frame at least as wide as they are (put it in a scrolling box).
   * `framed` ignores a number; the other looks ignore `'content'`.
   */
  partMinWidth?: number | 'content';
  /**
   * The `framed` look's ground: `'paper'` (default) or `'raised'`, the frame
   * and its unchosen parts on the raised surface with the on-sunken edge.
   */
  frame?: 'paper' | 'raised';
  /** Where a `framed` part draws its icon: beside the label (`'left'`, default) or above it (`'top'`). */
  iconPosition?: 'left' | 'top';
  /**
   * A part's least height, in design px (a touch target: 48). On the grouped
   * look it replaces the size's field height.
   */
  partMinHeight?: number;
  /** A part's side padding, in spacing units. On the grouped and framed looks it replaces the size's own. */
  partPaddingX?: number;
  /**
   * The grouped look's own height, in design px: the parts centre in it with
   * no margin above or below them (the gap between them stays). Ignored by
   * `segmented` and `fit`, whose frame is their parts' height.
   */
  groupHeight?: number;
  /** The grouped and framed looks' label type size, in design px; unset, the size's own. */
  labelSize?: number;
  /** The grouped and framed looks' label weight; unset, medium (500). `regular` is 400. */
  labelWeight?: ToggleLabelWeight;
  /** Every option takes no input and reads disabled; the chosen one keeps its place. */
  disabled?: boolean;
  /**
   * A save is in flight: the control keeps its look, ignores a tap and says
   * `aria-busy` (FUT-3830, FUT-3881). Unlike `disabled`, nothing greys out.
   */
  busy?: boolean;
  glow?: boolean;
  glass?: boolean;
  gradient?: boolean;
  'aria-label'?: string;
  /**
   * The container's test id; each part gets `${dataTestId}-item-${value}`.
   * @default 'toggle-group'
   */
  dataTestId?: string;
}
