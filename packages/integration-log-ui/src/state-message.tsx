import Button from '@mui/material/Button';
import CircularProgress from '@mui/material/CircularProgress';
import Paper from '@mui/material/Paper';
import Typography from '@mui/material/Typography';
import type { JSX } from 'react';

interface StateMessageProps {
  kind: 'loading' | 'empty' | 'error' | 'info';
  text: string;
  action?: { label: string; onClick: () => void };
  testId?: string;
}

/** One card for every non-data state: loading, empty, error (with its retry) and prompts. */
export function StateMessage({ kind, text, action, testId }: StateMessageProps): JSX.Element {
  return (
    <Paper
      variant="outlined"
      role={kind === 'error' ? 'alert' : 'status'}
      data-testid={testId}
      sx={{ p: 3, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 1.5, textAlign: 'center' }}
    >
      {kind === 'loading' ? <CircularProgress size={24} aria-hidden /> : null}
      <Typography color={kind === 'error' ? 'error' : 'text.secondary'}>{text}</Typography>
      {action ? (
        <Button variant="outlined" onClick={action.onClick} sx={{ minHeight: 40, textTransform: 'none' }}>
          {action.label}
        </Button>
      ) : null}
    </Paper>
  );
}
