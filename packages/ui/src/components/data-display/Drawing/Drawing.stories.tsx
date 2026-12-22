import type { Meta, StoryObj } from '@storybook/react-vite';

import { Drawing } from './Drawing';
import { Box } from '../../layout/Box/Box';

/** A floor plan in its own colours: a drawing keeps them on a light and a dark surface. */
const PLAN = `<svg viewBox="0 0 200 120">
  <rect x="2" y="2" width="196" height="116" rx="8" fill="#f4efe6" stroke="#8a7f70" stroke-width="2"/>
  <rect x="14" y="14" width="60" height="40" fill="#2f6f4e"/>
  <rect x="86" y="14" width="100" height="40" fill="#c8862b"/>
  <circle cx="44" cy="88" r="20" fill="#35618e"/>
  <path d="M86 104 L136 68 L186 104 Z" fill="#a8432f"/>
</svg>`;

const meta: Meta<typeof Drawing> = {
  title: 'Data Display/Drawing',
  component: Drawing,
  parameters: { layout: 'padded' },
  tags: ['autodocs', 'component:Drawing'],
  args: { svg: PLAN, width: 200, height: 120, label: 'Floor plan', dataTestId: 'plan' },
};

export default meta;
type Story = StoryObj<typeof meta>;

/** Named: read by a screen reader as an image. */
export const Default: Story = {};

/** No name: decorative, hidden from assistive technology. */
export const Decorative: Story = { args: { label: undefined } };

/** One `viewBox`, two boxes: the document scales, keeping its own proportions. */
export const Scaled: Story = {
  render: (args) => (
    <Box>
      <Drawing {...args} width={100} height={60} dataTestId="small" />
      <Drawing {...args} width={300} height={100} dataTestId="wide" />
    </Box>
  ),
};
