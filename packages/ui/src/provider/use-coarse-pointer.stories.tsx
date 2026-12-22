import type { Meta, StoryObj } from '@storybook/react-vite';
import React from 'react';

import { useCoarsePointer } from './use-coarse-pointer';
import { Text } from '../components/typography/Text/Text';

/**
 * `useCoarsePointer`, read live: `sim` on a touch screen (or with a touch
 * device emulated in the browser's tools), `não` with a mouse. The web asks
 * `matchMedia`; native always answers `sim`.
 */
const Readout = () => <Text dataTestId="coarse-pointer">{`toque: ${useCoarsePointer() ? 'sim' : 'não'}`}</Text>;

const meta: Meta<typeof Readout> = {
  title: 'Provider/useCoarsePointer',
  component: Readout,
  parameters: { layout: 'padded' },
  tags: ['autodocs', 'component:useCoarsePointer'],
};

export default meta;
type Story = StoryObj<typeof meta>;

export const Live: Story = {};
