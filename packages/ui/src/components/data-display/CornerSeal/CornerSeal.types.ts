import type { CornerSealBaseProps } from './CornerSeal.base';

export type { CornerSealBaseProps, CornerSealNarrow, CornerSealOffset, CornerSealOrigin, CornerSealPhase } from './CornerSeal.base';

/** The web `CornerSeal`: the shared contract, and the test id as the DOM spells it. */
export interface CornerSealProps extends CornerSealBaseProps {
  'data-testid'?: string;
}
