import type { Meta, StoryObj } from '@storybook/react-vite';
import * as React from 'react';

import { Collapsible } from './Collapsible';
import { CollapsibleChevron } from './Collapsible.chevron';
import { Button } from '../../form/Button/Button';
import { Text } from '../../typography/Text/Text';
import { Box } from '../Box/Box';

const meta: Meta<typeof CollapsibleChevron> = {
  title: 'Layout/Collapsible/Chevron',
  component: CollapsibleChevron,
  parameters: { layout: 'padded' },
  tags: ['autodocs', 'component:Collapsible'],
};

export default meta;
type Story = StoryObj<typeof meta>;

const Row = ({ startsOpen }: { startsOpen: boolean }): React.JSX.Element => {
  const [open, setOpen] = React.useState(startsOpen);
  return (
    <Box dataTestId={startsOpen ? 'row-open' : 'row-closed'}>
      <Button variant="text" color="neutral" fullWidth aria-expanded={open} onClick={() => setOpen(!open)} iconPosition="right" icon={<CollapsibleChevron open={open} />}>
        Order total $42.00
      </Button>
      <Collapsible open={open} keepMounted>
        <Text color="secondary">Two items and the delivery.</Text>
      </Collapsible>
    </Box>
  );
};

/** The chevron of a row that draws its own toggle: down while closed, up while open. */
export const OnARow: Story = {
  args: { open: false },
  render: () => (
    <Box gap={2} dataTestId="story-chevron">
      <Row startsOpen={false} />
      <Row startsOpen />
    </Box>
  ),
};
