import type { StepCardListBaseProps } from './StepCardList.base';
import type { RevealOptions } from '../../../utils/reveal-block';

export type { StepCardItem, StepCardListBaseProps, StepCardState } from './StepCardList.base';

/** Props for {@link StepCardList}: the shared contract, plus the browser's scroll reveal. */
export interface StepCardListProps extends StepCardListBaseProps {
  /**
   * Scroll just far enough that a step that BECOMES current reads whole, and
   * follow it while its content settles. Pass the sticky bars' insets here;
   * `false` turns the scroll off. Honours `prefers-reduced-motion`.
   */
  reveal?: RevealOptions | false;
  /** Elements whose resize re-runs the reveal (the sticky bars the insets measure). */
  revealWatch?: readonly (Element | null)[];
}
