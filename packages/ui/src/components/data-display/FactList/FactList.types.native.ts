import type { FactListBaseProps } from './FactList.base';

export type { Fact, FactListBaseProps } from './FactList.base';

export interface FactListProps extends FactListBaseProps {
  'data-testid'?: string;
}
