import type { CornerSealBaseProps } from './CornerSeal.base';

export type { CornerSealBaseProps, CornerSealNarrow, CornerSealOrigin, CornerSealPhase } from './CornerSeal.base';

/** The web `CornerSeal`: the shared contract, and the test id as the DOM spells it. */
export interface CornerSealProps extends CornerSealBaseProps {
  'data-testid'?: string;
}
