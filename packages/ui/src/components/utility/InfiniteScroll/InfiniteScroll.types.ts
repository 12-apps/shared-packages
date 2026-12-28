import type { InfiniteScrollBaseProps } from './InfiniteScroll.base';

export type {
  InfiniteScrollBaseProps,
  InfiniteScrollState,
  InfiniteScrollVariant,
} from './InfiniteScroll.base';

/** The web `InfiniteScroll`: the shared contract, plus what only a DOM has. */
export interface InfiniteScrollProps extends InfiniteScrollBaseProps {
  className?: string;
  style?: React.CSSProperties;
  scrollableTarget?: string | HTMLElement; // For custom scroll containers
}
