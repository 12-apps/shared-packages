import type { ReactNode } from 'react';

/**
 * THE CONTRACT BOTH `DescriptionItem` RENDERERS HONOUR.
 *
 * No MUI and no react-native here: this file ships in both declaration outputs.
 */
export type DescriptionItemOrientation = 'vertical' | 'horizontal';
export type DescriptionItemAlign = 'start' | 'center' | 'end';

export interface DescriptionItemBaseProps {
  /**
   * The label text to display
   */
  label: string;

  /**
   * The value to display - can be text, number, or any React node
   */
  value: ReactNode;

  /**
   * Layout orientation
   * - `vertical`: Label above value (default)
   * - `horizontal`: Label and value side by side
   */
  orientation?: DescriptionItemOrientation;

  /**
   * Which edge the label and value line up on.
   *
   * - `start` (default): both flush left, the reading order for a form or a
   *   description list.
   * - `center`: both centred over each other — for a pair sitting in a column
   *   of its own, where a left-flush label over a shorter value looks unhinged
   *   from it.
   * - `end`: both flush right, which is what a numeric column wants so its
   *   digits line up with the value above and below.
   *
   * Applies to `vertical`; a `horizontal` pair is already a single line.
   */
  align?: DescriptionItemAlign;

  /**
   * Test ID for testing purposes
   */
  'data-testid'?: string;
}

/** The root's test id when the caller gives none; `-label` and `-value` follow it. */
export const DESCRIPTION_ITEM_TEST_ID = 'description-item';

/** Plain text gets the component's own typography; anything else is rendered as given. */
export const isPlainValue = (value: ReactNode): value is string | number =>
  typeof value === 'string' || typeof value === 'number';
