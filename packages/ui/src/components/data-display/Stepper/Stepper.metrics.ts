import type { SizeValue } from '../../../tokens/vocabulary';

/**
 * The numbers both renderers read (FUT-6984).
 *
 * The five house stops, drawn rather than collapsed: these were two-way
 * ternaries on `sm`, which is what a two-value size prop allows; with the full
 * scale they have to be real values or the three new stops would render
 * identically to `md` and the prop would be a lie.
 */
export const STEP_MIN_WIDTH: Record<SizeValue, number> = { xs: 44, sm: 56, md: 80, lg: 96, xl: 112 };
export const STEP_ICON_SIZE: Record<SizeValue, number> = { xs: 14, sm: 18, md: 24, lg: 30, xl: 36 };
/** Circle diameter per size. */
export const CIRCLE_SIZE: Record<SizeValue, number> = { xs: 24, sm: 32, md: 48, lg: 60, xl: 72 };
/** A horizontal connector's shortest dash; its 8px margins either side add 16. */
export const CONNECTOR_MIN = 8;
/** `dense`: the type every label is set in, and the connector's shortest dash and its side margins. */
export const DENSE_FONT_SIZE = 11;
export const DENSE_LINE_HEIGHT = 1.25;
export const DENSE_CONNECTOR = 6;
/** A connector's thickness, its margins, and a vertical connector's length. */
export const CONNECTOR_THICKNESS = 2;
export const CONNECTOR_MARGIN = 8;
export const VERTICAL_CONNECTOR_LENGTH = 32;
/** A horizontal step's content column never grows past this. */
export const STEP_CONTENT_MAX_WIDTH = 150;
/** The label's gap under the circle: 8px, 2px at `sm`. */
export const labelGap = (size: SizeValue): number => (size === 'sm' ? 2 : 8);
/** The label's type: `caption` at `sm`, `body2` otherwise. */
export const labelVariantFor = (size: SizeValue): 'caption' | 'body2' => (size === 'sm' ? 'caption' : 'body2');

/** A step's own press, by the web's rule: clickable, not disabled, and (linear) not the step already on. */
export function stepIsClickable(
  clickable: boolean,
  disabled: boolean | undefined,
  variant: 'linear' | 'non-linear',
  isActive: boolean,
): boolean {
  return clickable && !disabled && (variant === 'non-linear' || !isActive);
}

/** The circle's accessible name: "Step 2: Pagamento (optional) (current)". */
export function stepAriaLabel(
  labels: { step: (n: number, label: string) => string; optional: string; completed: string; current: string },
  index: number,
  step: { label: string; optional?: boolean },
  isActive: boolean,
  isCompleted: boolean,
): string {
  const state = isCompleted ? ` (${labels.completed})` : isActive ? ` (${labels.current})` : '';
  return `${labels.step(index + 1, step.label)}${step.optional ? ` (${labels.optional})` : ''}${state}`;
}
