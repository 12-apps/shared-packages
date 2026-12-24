// RULE 1 clean fixture (FUT-7240) — linted as a native file of packages/payments/frontend/.
// The native build of a payments piece is made of the shared ui library, by any subpath.
import { useTheme } from '@12-apps/ui';
import { Button } from '@12-apps/ui/form/Button';

import type { TenderSplitProps } from './tender-split.base';

export const wired = { useTheme, Button };
export type Props = TenderSplitProps<string>;
