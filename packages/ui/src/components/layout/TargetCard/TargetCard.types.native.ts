import type { TargetCardBaseProps } from './TargetCard.base';
import type { CardElement } from '../Card/Card.base';

export type { TargetCardBaseProps, TargetCardHeadingLevel } from './TargetCard.base';

/** The native `TargetCard`: the shared contract; `as` is the web's element, ignored here. */
export interface TargetCardProps extends TargetCardBaseProps {
  as?: CardElement;
}
