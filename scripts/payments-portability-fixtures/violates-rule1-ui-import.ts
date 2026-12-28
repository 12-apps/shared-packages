// RULE 1 violation fixture (FUT-7302) — the ui library named anywhere but under
// packages/card-terminal/src/react/: card-terminal's other entries, a folder
// that only looks like `react`, and payments but for the frontend's native files.
import { useTheme } from '@12-apps/ui';
import { Button } from '@12-apps/ui/form/Button';

export const wired = { useTheme, Button };
