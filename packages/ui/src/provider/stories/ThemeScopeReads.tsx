import React from 'react';

import { StatusMark } from '../../components/data-display/StatusMark/StatusMark';
import { Box } from '../../components/layout/Box/Box';
import { Text } from '../../components/typography/Text/Text';
import { useUiTheme } from '../use-ui-theme';

/** The four soft signals, each painting its soft ground. */
const Signals = () => (
  <Box direction="row" gap={1} align="center">
    <StatusMark tone="success" glyph="✓" label="Done" />
    <StatusMark tone="warning" glyph="!" label="Late" />
    <StatusMark tone="error" glyph="!" label="Missing" />
    <StatusMark tone="info" glyph="i" label="Note" />
  </Box>
);

/** The card the ThemeScope stories repeat: the theme's mode, its sunken and raised surfaces, and its soft signals. */
export const Reads = ({ label, testId }: { label: string; testId: string }) => {
  const theme = useUiTheme();
  return (
    <Box bg="sunken" bordered radius="md" p={2} gap={1} dataTestId={testId}>
      <Text weight="semibold">{label}</Text>
      <Box bg="raised" bordered radius="md" p={1.5} gap={1}>
        <Text size="sm" dataTestId={`${testId}-mode`}>{`mode: ${theme.mode}`}</Text>
        <Signals />
      </Box>
    </Box>
  );
};
