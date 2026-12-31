import type { ReactNode } from 'react';

import type { ColorValue, SizeValue } from '../../../tokens/vocabulary';

/**
 * THE CONTRACT BOTH RENDERERS HONOUR — and nothing else.
 *
 * This file imports no MUI and no react-native, on purpose: it is in BOTH
 * declaration outputs (`dist/types` and `dist/types-native`), and a native
 * consumer has no `@mui/material` to resolve a type import against.
 */
export type ProgressVariant = 'linear' | 'circular' | 'segmented' | 'gradient' | 'glass';
export type ProgressSize = SizeValue;
/** What the circular track is drawn in: a semantic hue, or the theme's `divider`. */
export type ProgressTrackColor = ColorValue | 'divider';

/** Design px, or `space(N)`: N steps of the theme's spacing (`space(3)` is 24px on a spacing of 8). */
export type ProgressDiameter = number | `space(${number})`;

export interface ProgressBaseProps {
  /**
   * The variant of the progress
   */
  variant?: ProgressVariant;

  /**
   * The size of the progress
   */
  size?: ProgressSize;

  /**
   * The color of the progress
   */
  color?: ColorValue;

  /**
   * Whether the progress should have a glow effect
   */
  glow?: boolean;

  /**
   * Whether the progress should have a pulse animation
   */
  pulse?: boolean;

  /**
   * Show percentage text
   */
  showLabel?: boolean;

  /**
   * Custom label text
   */
  label?: string;

  /**
   * Custom content in the circular dial's center, independent of its value or
   * animation. Replaces the visual label when non-null; ignored by other
   * variants. Compose non-interactive content and name the progressbar with
   * `aria-label` separately. Omit or pass null to keep `showLabel`/`label`.
   */
  centerContent?: ReactNode;

  /**
   * Number of segments for segmented variant
   */
  segments?: number;

  /**
   * Thickness for circular variant
   */
  thickness?: number;

  /**
   * Diameter of the circular variant: design px through the type scale, or
   * `space(N)`, that many steps of the theme's spacing at any text size.
   */
  circularSize?: ProgressDiameter;

  /**
   * Draws the unfilled ring behind the arc of the circular variant. `true` is
   * the theme's `divider`; a name draws it in that colour. Absent or `false`
   * leaves the arc on its own. Ignored by other variants. With `track`,
   * className/style/sx/classes.root style the whole dial; the arc's colour
   * comes from `color`.
   *
   * With `fillMs` it colours the track of the linear bar the same way; absent or
   * `false` keeps the bar's own hue at a tenth.
   */
  track?: boolean | ProgressTrackColor;

  /**
   * Rounds the ends of the circular variant's arc. A value of 0 draws no arc,
   * so it draws no cap either. Ignored by other variants.
   */
  roundCap?: boolean;

  /**
   * The progress is drawn beside words that already say it, or inside an
   * element that is named itself: the bar, the dial's arc or the segments are
   * hidden from assistive technology, with no `progressbar` role and no value.
   * `centerContent` and a label stay readable.
   */
  decorative?: boolean;

  /**
   * How far along, 0 to 100. Absent means INDETERMINATE — the bar animates
   * rather than reporting progress.
   */
  value?: number;

  /**
   * The linear bar fills by itself, from empty to full, at an even pace over
   * this many milliseconds: the time left before something happens. It takes the
   * place of `value`, and `pulse` is ignored. The bar only DRAWS the time: the
   * caller's own timer does what happens at the end. Another `fillMs` keeps the
   * bar where it is and fills the rest at the new pace: from half way, 6000
   * leaves 3000 to go. A full bar stays full, and the change never moves it back;
   * to start over, give the component a new `key`. On the web, a bar hidden with
   * `display: none` starts from empty when it is shown again. It is hidden from assistive technology, so say the
   * wait in text beside it. Someone who asked for less motion sees it step once
   * a second (of its first `fillMs`) instead of gliding. Ignored by the circular and segmented variants.
   */
  fillMs?: number;

  /**
   * Holds a bar that fills by itself (`fillMs`) where it is, in the theme's
   * secondary text colour. Back to `false`, it goes on from there. A bar that
   * starts paused is empty.
   */
  paused?: boolean;

  /**
   * Test ID for testing purposes. Names the component: the wrapper takes it,
   * and the bar, the segments and the label derive theirs from it.
   */
  dataTestId?: string;

  /** React Native's spelling of {@link ProgressBaseProps.dataTestId}. */
  testID?: string;

  /**
   * NOT the component's id. It is an attribute the caller is putting on the
   * ELEMENT the progress draws — the bar for a linear or circular progress,
   * the wrapper for a segmented one — which is where it has always landed on
   * the web, along with every other unrecognised prop.
   */
  'data-testid'?: string;
}
