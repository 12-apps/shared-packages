import type { CornerSealBaseProps } from './CornerSeal.base';

export type { CornerSealBaseProps, CornerSealNarrow, CornerSealOrigin, CornerSealPhase } from './CornerSeal.base';

/** The native `CornerSeal`: the shared contract, and the test id as the shared stories spell it. */
export interface CornerSealProps extends CornerSealBaseProps {
  'data-testid'?: string;
}
