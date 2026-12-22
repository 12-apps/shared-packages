import type { StatCardBaseProps } from './StatCard.base';

export type {
  StatCardBaseProps,
  StatCardDelta,
  StatCardDeltaDirection,
  StatCardDeltaTone,
} from './StatCard.base';

/** Props for the `StatCard` KPI tile. */
export interface StatCardProps extends StatCardBaseProps {
  /** Custom className for the tile root. */
  className?: string;
}
