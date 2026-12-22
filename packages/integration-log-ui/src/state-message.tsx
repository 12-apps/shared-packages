import { Progress } from '@12-apps/ui/data-display/Progress';
import { Button } from '@12-apps/ui/form/Button';
import { Box } from '@12-apps/ui/layout/Box';
import { Text } from '@12-apps/ui/typography/Text';
import type { JSX } from 'react';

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
    <Box
      align="center"
      gap={1.5}
      p={3}
      bg="paper"
      bordered
      radius="1x"
      role={kind === 'error' ? 'alert' : 'status'}
      dataTestId={testId}
    >
      {kind === 'loading' ? <Progress variant="circular" circularSize={24} aria-hidden /> : null}
      <Text align="center" color={kind === 'error' ? 'danger' : 'secondary'} wrapAnywhere>
        {text}
      </Text>
      {actions.length > 0 ? (
        <Box direction="row" wrap justify="center" gap={1}>
          {actions.map((action) => (
            <Button
              key={action.label}
              variant="outline"
              size="sm"
              minTapHeight={40}
              onClick={action.onClick}
              dataTestId={action.testId}
            >
              {action.label}
            </Button>
          ))}
        </Box>
      ) : null}
    </Box>
  );
}
