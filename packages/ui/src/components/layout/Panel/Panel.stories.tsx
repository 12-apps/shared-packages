import type { Meta, StoryObj } from '@storybook/react-vite';

import { Panel } from './Panel';
import { TillStep } from './Panel.stories.fixture';

const meta: Meta<typeof Panel> = {
  title: 'Layout/Panel',
  component: Panel,
  parameters: { layout: 'centered' },
  tags: ['autodocs'],
};

export default meta;
type Story = StoryObj<typeof meta>;

export const Wide: Story = { render: () => <TillStep width={720} /> };

export const Narrow: Story = { render: () => <TillStep width={360} /> };

export const LongBodyScrollsInside: Story = { render: () => <TillStep width={720} rows={12} /> };
