// RULE 1 clean fixture (FUT-7302) — linted as packages/card-terminal/src/react/<file>.
// The terminal's screens are built from the shared ui library, by any subpath.
import { useTheme } from '@12-apps/ui';
import { Button } from '@12-apps/ui/form/Button';

import type { TerminalPort } from '../link';

export const wired = { useTheme, Button };
export type Port = TerminalPort;
