import type { Meta, StoryObj } from '@storybook/react-vite';
import React from 'react';

import { Progress } from './Progress';
import { Icon } from '../../../icons';
import { Box } from '../../layout/Box/Box';

const meta: Meta<typeof Progress> = {
  title: 'Feedback/Progress/Dial',
  component: Progress,
  tags: ['autodocs', 'component:Progress'],
};

export default meta;
type Story = StoryObj<typeof meta>;

/** Four sizes on the spacing scale, at three times of a wait. Each dial is named by the box it sits in. */
export const OnTheSpacingScale: Story = {
  render: () => (
    <Box gap={2}>
      {(['info', 'success', 'warning'] as const).map((color, row) => (
        <Box key={color} direction="row" align="center" gap={1} wrap>
          {([3, 3.5, 4, 5] as const).map((steps) => (
            <Box key={steps} role="img" aria-label={`${(row + 1) * 25}% of the time spent`}>
              <Progress
                variant="circular"
                value={(row + 1) * 25}
                color={color}
                track
                roundCap
                decorative
                thickness={(3.5 / 36) * 44}
                circularSize={`space(${steps})`}
                centerContent={<Icon name="History" size={steps < 4 ? 'px(16)' : 'px(20)'} />}
              />
            </Box>
          ))}
        </Box>
      ))}
    </Box>
  ),
};
