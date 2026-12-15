import type { StatusMarkBaseProps } from './StatusMark.base';

export type { StatusMarkBaseProps, StatusMarkTone } from './StatusMark.base';

/** The web `StatusMark`: the shared contract, plus the DOM's class hook (a `Chip` sets its icon class on it). */
export interface StatusMarkProps extends StatusMarkBaseProps {
  className?: string;
  'data-testid'?: string;
}
