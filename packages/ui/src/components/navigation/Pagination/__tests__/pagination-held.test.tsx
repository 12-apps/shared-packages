/** The web `Pagination` under a press and under the keyboard's focus: MUI's ripple takes no number or arrow under the theme's number (FUT-8234). */
import { readsWhileHeld } from '../../../../test-utils/__tests__/held-paint';
import { Pagination } from '../Pagination';
import type { PaginationColor, PaginationVariant } from '../Pagination.base';

const list = (variant: PaginationVariant, color: PaginationColor = 'primary'): React.ReactElement => (
  <Pagination pageSizeLabel="Per page" page={2} count={3} onChange={() => undefined} variant={variant} color={color} />
);

readsWhileHeld({ default: list('default'), rounded: list('rounded'), dots: list('dots'), minimal: list('minimal'), neutral: list('default', 'neutral') });
