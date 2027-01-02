import type { BoxBaseProps } from './Box.base';
import type { BoxGroupProps } from './box-group-props';

/**
 * A `Box`'s layout props WITHOUT the roles only the web `Box` asks the host's
 * theme for: a `soft-<signal>` ground (`uiSoftSignal`), the `on-sunken` edge
 * (`uiSurfaces.borderOnSunken`), `transition`, `shadow` (the host's black) and
 * `bgFade`, nor `flow` and `plain`, `hover` and the props for its children as a group, which are a `Box`'s own. A component that resolves
 * the layout itself (`RowButton`, `TargetCard`) takes these, so it never
 * accepts a value it would draw without the host's answer.
 */
export type BoxPropsWithoutHostRoles = Omit<BoxBaseProps, 'bg' | 'borderColor' | 'transition' | 'shadow' | 'shadowColor' | 'bgFade' | 'flow' | 'plain' | keyof BoxGroupProps> & {
  /** A `Box`'s `bg`, but for the soft grounds: those are a `Box`'s. */
  bg?: Exclude<BoxBaseProps['bg'], `soft-${string}`>;
  /** A `Box`'s `borderColor`, but for `on-sunken`: that is a `Box`'s. */
  borderColor?: Exclude<BoxBaseProps['borderColor'], 'on-sunken'>;
};
