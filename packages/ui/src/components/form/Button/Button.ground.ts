import { blend } from '../../../tokens/color';
import type { ButtonGround, ButtonVariant } from './Button.base';
import { BOUNDARY_MIN_CONTRAST, holdContrast, LABEL_MIN_CONTRAST, type Absolutes } from './Button.hover';

/**
 * A BUTTON ON A SOFT GROUND KEEPS ITS PAIRS AT AA (FUT-7256).
 *
 * A button with no fill of its own (`outline`, `text`, `ghost`, `glass`) is
 * read on whatever is under it, and its inks are held against the page, the
 * paper and the raised surface: the grounds it can know. A soft signal ground
 * (`Box`'s `bg="soft-success"`) is none of them. On a host's soft success
 * fill a primary outline label read 4.27:1 by day, and its hovered label and
 * edge fell further under the wash. No context carries a ground down the tree
 * on either renderer, so the button is told: `ground`, in `Box`'s own names.
 *
 * Renderer-free: the web's styles and native's paint both read this file.
 */

/** The palette signal a soft ground is tinted with. */
export const GROUND_SIGNAL: Record<ButtonGround, 'success' | 'warning' | 'error' | 'info'> = {
  'soft-success': 'success',
  'soft-warning': 'warning',
  'soft-danger': 'error',
  'soft-info': 'info',
};

const GROUNDED_VARIANTS: ReadonlySet<ButtonVariant> = new Set<ButtonVariant>(['outline', 'text', 'ghost', 'glass']);

/** Whether `ground` changes this variant: one whose label sits on its own fill (`solid`, `gradient`) reads no ground. */
export const readsGround = (variant: ButtonVariant | string | undefined): boolean => GROUNDED_VARIANTS.has(variant as ButtonVariant);

/** What a button with no fill of its own paints, before the ground is known. */
export interface Grounded {
  /** The soft ground under the button, opaque. */
  ground: string;
  /** The label's ink as the variant chose it. */
  ink: string;
  /** The colour of the layer the button lays over the ground; unset, the held label ink (an outline's own wash). */
  tint?: string;
  /** How much of `tint` lies over the ground at rest (glass); 0 by default. */
  restAlpha?: number;
  /** How much of `tint` lies over the ground hovered or pressed. */
  litAlpha: number;
  /** The border at rest, when the variant draws one that bounds the control. */
  edge?: string;
  /** The border hovered or pressed. */
  litEdge?: string;
}

export interface GroundedPaint {
  /** The label at rest: 4.5:1 on the ground. */
  ink: string;
  /** The label hovered: 4.5:1 on the washed ground. */
  litInk: string;
  /** One ink for both states, for a renderer whose label cannot change on press. */
  steadyInk: string;
  /** The colour the wash is laid in. */
  tint: string;
  /** The border at rest: 3:1 on the ground. */
  edge?: string;
  /** The border hovered or pressed: 3:1 on the ground outside it and on the washed ground inside it. */
  litEdge?: string;
}

/**
 * The inks and edges of a button on `ground`. Each starts as the variant's
 * own colour and moves only when it misses its ratio, by the first step of
 * {@link holdContrast} that holds, so a pair that already passed is unchanged.
 * Throws on a ground it cannot read (`var(--x)`): the caller then leaves the
 * button as it is without the prop.
 */
export function paintOnGround({ ground, ink, tint, restAlpha = 0, litAlpha, edge, litEdge }: Grounded, absolutes: Absolutes): GroundedPaint {
  const under = (layer: string, amount: number): string => (amount > 0 ? blend(ground, layer, amount) : ground);
  // A tint of the label's own ink is known only once the ink is held; a variant with one at rest (glass) names its tint.
  const held = holdContrast(ink, [under(tint ?? ink, restAlpha)], LABEL_MIN_CONTRAST, absolutes);
  const layer = tint ?? held;
  const rest = under(layer, restAlpha);
  const lit = under(layer, litAlpha);
  return {
    ink: held,
    litInk: holdContrast(held, [lit], LABEL_MIN_CONTRAST, absolutes),
    steadyInk: holdContrast(held, [rest, lit], LABEL_MIN_CONTRAST, absolutes),
    tint: layer,
    ...(edge === undefined ? {} : { edge: holdContrast(edge, [rest], BOUNDARY_MIN_CONTRAST, absolutes) }),
    ...(litEdge === undefined ? {} : { litEdge: holdContrast(litEdge, [ground, lit], BOUNDARY_MIN_CONTRAST, absolutes) }),
  };
}
