import type * as React from 'react';

import type { BoxPx } from '../../layout/Box/box-px';

/**
 * THE CONTRACT BOTH `CornerSeal` RENDERERS HONOUR.
 *
 * No MUI and no react-native here: this file ships in both declaration outputs.
 */

/**
 * Where the seal is in its life: at rest (`shown`), fading out before the
 * caller takes it away (`leaving`), or hopping off because what it marked was
 * done (`exiting`). Arriving is not a phase: it is `shown` with `entrance`.
 */
export type CornerSealPhase = 'shown' | 'leaving' | 'exiting';

/**
 * An offset from the parent's edge. A number is design px, which follows the
 * type scale on the web; `px(N)` (see {@link BoxPx}) is that very px at any
 * text size, for a drawing of a fixed size.
 */
export type CornerSealOffset = number | BoxPx;

/**
 * The left offset the seal takes while its CONTAINER is narrower than `width`
 * (design px), in the shape of `Box`'s `below`: the space the card is given,
 * never the viewport's. `container` names the ancestor `Box` (its `container`
 * prop) to measure; unset, the nearest one.
 */
export interface CornerSealNarrow {
  width: number;
  container?: string;
  /** The left offset there, in design px or a fixed `px(N)`. */
  left: CornerSealOffset;
}

/** The point the tilt turns about, as percentages of the seal's own box (`{ x: 50, y: 50 }` is its centre). */
export interface CornerSealOrigin {
  x: number;
  y: number;
}

export interface CornerSealBaseProps {
  /** The drawing. The seal's layout box is the drawing's. */
  children: React.ReactNode;
  /** From the parent's top edge (see {@link CornerSealOffset}); negative hangs the seal over it. */
  top: CornerSealOffset;
  /** From the parent's left edge (see {@link CornerSealOffset}); negative hangs the seal over it. */
  left: CornerSealOffset;
  /** A closer left offset under a container width (see {@link CornerSealNarrow}). */
  narrow?: CornerSealNarrow;
  /** The tilt's origin (see {@link CornerSealOrigin}); the centre by default. */
  origin?: CornerSealOrigin;
  /** `shown` by default (see {@link CornerSealPhase}). */
  phase?: CornerSealPhase;
  /**
   * The drawing arrived live, in front of the person: the seal says so in
   * `data-seal-motion` (`auto`, else `none`) and, with `popIn`, pops in when
   * it mounts. `false` by default: a seal that was already there stands still.
   */
  entrance?: boolean;
  /**
   * Whether `entrance` also plays the seal's own pop-in. `true` by default;
   * `false` for a drawing that brings its own arrival and wants the seal still.
   */
  popIn?: boolean;
  /** How long the `leaving` movement takes, in ms. Without it `leaving` does not move. */
  leaveMs?: number;
  /**
   * The seal is decoration, hidden from assistive technology (the state is
   * said in words beside it). `true` by default; `false` for a drawing whose
   * own title is part of what the card is called.
   */
  decorative?: boolean;
  /** A short name for what the seal marks, written as `data-seal`. Nothing is written without one. */
  kind?: string;
  testID?: string;
  dataTestId?: string;
}
