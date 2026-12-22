import type { StatCardBaseProps } from './StatCard.base';

export type {
  StatCardBaseProps,
  StatCardDelta,
  StatCardDeltaDirection,
  StatCardDeltaTone,
} from './StatCard.base';

/** The native `StatCard`: the shared contract. `className` is the web's alone. */
export interface StatCardProps extends StatCardBaseProps {
  testID?: string;
  'data-testid'?: string;
}
