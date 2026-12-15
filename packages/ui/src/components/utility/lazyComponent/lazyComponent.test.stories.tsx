import type { Meta, StoryObj } from '@storybook/react-vite';
import * as React from 'react';
import { expect, waitFor, within } from 'storybook/test';

import { lazyComponent } from './lazyComponent';
import { Text } from '../../typography/Text';

/** Resolves on the next macrotask, as a fetched chunk does. */
const Loaded = lazyComponent(
  () =>
    new Promise<{ default: () => React.JSX.Element }>((resolve) => {
      setTimeout(() => resolve({ default: () => <Text dataTestId="loaded">loaded</Text> }), 50);
    }),
);

function Probe() {
  return (
    <React.Suspense fallback={<Text dataTestId="fallback">loading</Text>}>
      <Loaded />
    </React.Suspense>
  );
}

const meta: Meta<typeof Probe> = {
  title: 'Utility/lazyComponent/Tests',
  component: Probe,
  parameters: { layout: 'centered' },
  tags: ['test'],
};

export default meta;
type Story = StoryObj<typeof meta>;

/** The Suspense fallback gives way to the component the loader resolved. */
export const RendersTheLoadedComponent: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await waitFor(() => expect(canvas.getByTestId('loaded')).toHaveTextContent('loaded'));
    // The fallback gave way: the loaded text is all the canvas draws.
    await waitFor(() => expect(canvasElement).toHaveTextContent(/^loaded$/));
  },
};
