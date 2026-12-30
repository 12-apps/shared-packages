import type { Meta, StoryObj } from '@storybook/react-vite';

import { paperGround } from '../../../button-extras';
import { Box } from '../../layout/Box/Box';
import { Button } from './Button';

const meta: Meta<typeof Button> = {
  title: 'Form/Button/Paper',
  component: Button,
  parameters: { layout: 'padded' },
  tags: ['autodocs', 'component:Button'],
};

export default meta;
type Story = StoryObj<typeof meta>;

/**
 * `ground={paperGround()}`: the inverse of the filled button beside it. The
 * same outline on four grounds, plain on the left and with its own paper on
 * the right: the paper stays under the pointer, with a wash of the button's
 * colour over it.
 */
export const OnItsOwnPaper: Story = {
  render: () => (
    <Box gap={2} dataTestId="story-paper">
      {(['hover', 'soft-danger', 'soft-warning', 'soft-success'] as const).map((bg) => (
        <Box key={bg} direction="row" gap={1} p={2} bg={bg} radius="md" align="center" wrap>
          <Button variant="solid">Confirmar</Button>
          <Button variant="outline">Reabrir</Button>
          <Button variant="outline" ground={paperGround()} dataTestId={`paper-${bg}`}>
            Reabrir
          </Button>
          <Button variant="outline" ground={paperGround({ wash: 0.08 })}>
            Recibo
          </Button>
          <Button variant="outline" color="neutral" ground={paperGround()}>
            Mais
          </Button>
          <Button variant="outline" ground={paperGround()} disabled>
            Reabrir
          </Button>
        </Box>
      ))}
    </Box>
  ),
};
