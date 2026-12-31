import type { Meta, StoryObj } from '@storybook/react-vite';

import { Card, CardContent } from './Card';
import { breathingHalo } from '../../../box-extras';
import { Box } from '../Box';
import { Text } from '../../typography/Text';

const meta = {
  title: 'Cards/Card/Halo',
  component: Card,
  parameters: { layout: 'padded' },
} satisfies Meta<typeof Card>;

export default meta;
type Story = StoryObj;

/** Each ringed card waits for a person; its border takes the ring's colour, an accent's edge too. */
export const WaitsForSomeone: Story = {
  render: () => (
    <Box gap={3} maxWidth={360}>
      <Card variant="outlined" halo={breathingHalo('danger')} dataTestId="halo-outlined">
        <CardContent><Text>Delivery with nobody assigned</Text></CardContent>
      </Card>
      <Card variant="outlined" interactive halo={breathingHalo('warning')} dataTestId="halo-interactive">
        <CardContent><Text>Payment to review</Text></CardContent>
      </Card>
      <Card halo={breathingHalo('info')} dataTestId="halo-elevated">
        <CardContent><Text>New message</Text></CardContent>
      </Card>
      <Card accent="info" halo={breathingHalo('danger')} dataTestId="halo-accent">
        <Text>Accent, waiting</Text>
      </Card>
      <Card accent="info" dashed halo={breathingHalo('danger')} dataTestId="halo-dashed">
        <Text>Dashed accent, waiting</Text>
      </Card>
      <Card variant="outlined" dataTestId="halo-none">
        <CardContent><Text>Nothing waits</Text></CardContent>
      </Card>
    </Box>
  ),
};
