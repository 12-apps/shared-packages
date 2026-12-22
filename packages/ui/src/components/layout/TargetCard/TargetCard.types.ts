import type { TargetCardBaseProps } from './TargetCard.base';
import type { CardElement } from '../Card/Card.base';

export type { TargetCardBaseProps, TargetCardHeadingLevel } from './TargetCard.base';

/** The web `TargetCard`: the shared contract, and the element the card is. */
export interface TargetCardProps extends TargetCardBaseProps {
  /** The element the card is (`li`, `article`…); a `div` by default. */
  as?: CardElement;
}
