import type { ButtonVariant, SoftGroundName } from './Button.base';

export * from '../../../tokens/ground-paint';

/** The palette signal a soft ground is tinted with. */
export const GROUND_SIGNAL: Record<SoftGroundName, 'success' | 'warning' | 'error' | 'info'> = {
  'soft-success': 'success',
  'soft-warning': 'warning',
  'soft-danger': 'error',
  'soft-info': 'info',
};

const GROUNDED_VARIANTS: ReadonlySet<ButtonVariant> = new Set<ButtonVariant>(['outline', 'text', 'ghost', 'glass']);

/** Whether `ground` changes this variant: one whose label sits on its own fill (`solid`, `gradient`) reads no ground. */
export const readsGround = (variant: ButtonVariant | string | undefined): boolean => GROUNDED_VARIANTS.has(variant as ButtonVariant);
