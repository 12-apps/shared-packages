import type { Meta, StoryObj } from '@storybook/react-vite';

import { FactList } from './FactList';
import { Box } from '../../layout/Box';
import { Chip } from '../Chip';

const meta: Meta<typeof FactList> = {
  title: 'Data Display/FactList',
  component: FactList,
  parameters: { layout: 'centered' },
  tags: ['autodocs'],
};

export default meta;
type Story = StoryObj<typeof meta>;

const facts = [
  { key: 'state', label: 'State', value: <Chip label="Connected" size="sm" variant="soft" color="success" /> },
  { key: 'model', label: 'Model', value: 'Epson TM-T20X' },
  { key: 'activity', label: 'Last printed', value: 'Today at 12:40' },
];

export const Wide: Story = { render: () => <Box width={520}><FactList facts={facts} /></Box> };

export const Stacked: Story = { render: () => <Box width={320}><FactList facts={facts} /></Box> };
