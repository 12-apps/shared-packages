import type { ButtonBaseProps } from './Button.base';
import type { PartPaint } from '../../../tokens/page-around';

type ButtonDefaultedKeys =
  | 'variant'
  | 'color'
  | 'size'
  | 'loading'
  | 'iconPosition'
  | 'glow'
  | 'pulse'
  | 'ripple'
  | 'active';

/**
 * Generic over the renderer's own props: the web and the native `Button` pass
 * different handler types through, and both come back out untouched.
 */
type ResolvedButtonProps<P extends ButtonBaseProps<unknown, unknown>> = P &
  Required<Pick<ButtonBaseProps, ButtonDefaultedKeys>>;

const BUTTON_DEFAULTS: Required<Pick<ButtonBaseProps, ButtonDefaultedKeys>> = {
  variant: 'solid',
  color: 'primary',
  size: 'md',
  loading: false,
  iconPosition: 'left',
  glow: false,
  pulse: false,
  ripple: true,
  active: false,
};

// Strips explicitly-undefined props before the merge, so `size={undefined}` still
// falls back to the default exactly as a destructuring default would.
const definedProps = <P extends ButtonBaseProps<unknown, unknown>>(props: P): Partial<P> =>
  Object.fromEntries(
    Object.entries(props).filter(([, value]) => value !== undefined),
  ) as Partial<P>;

export const resolveButtonProps = <P extends ButtonBaseProps<unknown, unknown>>(props: P): ResolvedButtonProps<P> =>
  ({ ...BUTTON_DEFAULTS, ...definedProps(props) }) as ResolvedButtonProps<P>;

/**
 * What a button paints under its words, as `OnPage` takes it. A solid variant paints a fill it does not describe, and so do
 * the held look and the progress track (`over`) on any variant. Where the disabled look takes the place of that (`greyed`),
 * and on every other variant, it is a grey or a wash over what lies around, one that moves with the pointer and the focus.
 */
export const buttonPaper = (variant: ButtonBaseProps['variant'], greyed: boolean, over: boolean): PartPaint => ({
  veil: true,
  fill: over || (!greyed && (variant === 'solid' || variant === 'gradient')),
});
