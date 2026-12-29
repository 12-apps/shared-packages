import type { Meta, StoryObj } from '@storybook/react-vite';
import * as React from 'react';

import { copyText } from './copyText';
import { Button } from '../../form/Button';
import { Box } from '../../layout/Box';
import { Text } from '../../typography/Text';

const LINK = 'https://example.com/invite/7f3a';

/** A link and its copy button: the caller says what the answer was. */
function Demo() {
  const [answer, setAnswer] = React.useState('Not copied yet');
  const copy = async () => setAnswer((await copyText(LINK)) ? 'Copied' : 'The browser refused: select the link instead');
  return (
    <Box gap={2}>
      <Text>{LINK}</Text>
      <Box direction="row">
        <Button variant="outline" size="sm" onClick={() => void copy()}>
          Copy the link
        </Button>
      </Box>
      <Text color="secondary" dataTestId="answer">
        {answer}
      </Text>
    </Box>
  );
}

const meta: Meta<typeof Demo> = {
  title: 'Utility/copyText',
  component: Demo,
  parameters: { layout: 'padded' },
  tags: ['autodocs', 'component:copyText'],
};

export default meta;
type Story = StoryObj<typeof meta>;

/** `true` once the link is on the clipboard, `false` when the browser refuses. */
export const CopiesALink: Story = {};
