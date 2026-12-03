import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import CircularProgress from '@mui/material/CircularProgress';
import Paper from '@mui/material/Paper';
import Typography from '@mui/material/Typography';
import type { JSX } from 'react';

import { BUTTON_FOCUS_RING } from './segmented';

interface StateAction {
  label: string;
  onClick: () => void;
  testId?: string;
}

interface StateMessageProps {
  kind: 'loading' | 'empty' | 'error' | 'info';
  text: string;
  /** The next steps: a retry, or a wider window. */
  actions?: readonly StateAction[];
  testId?: string;
}

/** One card for every non-data state: loading, empty, error (with its retry) and prompts. */
export function StateMessage({ kind, text, actions = [], testId }: StateMessageProps): JSX.Element {
  return (
    <Paper
      variant="outlined"
      role={kind === 'error' ? 'alert' : 'status'}
      data-testid={testId}
      sx={{ p: 3, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 1.5, textAlign: 'center' }}
    >
      {kind === 'loading' ? <CircularProgress size={24} aria-hidden /> : null}
      <Typography color={kind === 'error' ? 'error' : 'text.secondary'} sx={{ overflowWrap: 'anywhere' }}>
        {text}
      </Typography>
      {actions.length > 0 ? (
        <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap', justifyContent: 'center' }}>
          {actions.map((action) => (
            <Button
              key={action.label}
              variant="outlined"
              onClick={action.onClick}
              sx={{ minHeight: 40, textTransform: 'none', ...BUTTON_FOCUS_RING }}
              data-testid={action.testId}
            >
              {action.label}
            </Button>
          ))}
        </Box>
      ) : null}
    </Paper>
  );
}
