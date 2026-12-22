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
   * Size for circular variant
   */
  circularSize?: number;

  /**
   * Draws the unfilled ring behind the arc of the circular variant. `true` is
   * the theme's `divider`; a name draws it in that colour. Absent or `false`
   * leaves the arc on its own. Ignored by other variants. With `track`,
   * className/style/sx/classes.root style the whole dial; the arc's colour
   * comes from `color`.
   */
  track?: boolean | ProgressTrackColor;

  /**
   * Rounds the ends of the circular variant's arc. A value of 0 draws no arc,
   * so it draws no cap either. Ignored by other variants.
   */
  roundCap?: boolean;

  /**
   * How far along, 0 to 100. Absent means INDETERMINATE — the bar animates
   * rather than reporting progress.
   */
  value?: number;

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
