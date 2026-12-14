import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, within } from 'storybook/test';

import { Link } from './Link';
import { RecordingRouter } from './Link.stories.fixture';

const meta: Meta<typeof Link> = {
  title: 'Navigation/Link/Tests',
  component: Link,
  parameters: { layout: 'centered' },
  tags: ['test'],
  decorators: [(Story) => <RecordingRouter><Story /></RecordingRouter>],
};

export default meta;
type Story = StoryObj<typeof meta>;

/** A press on an in-app link goes through the host router, not a page load. */
export const PressGoesThroughTheRouter: Story = {
  args: { to: '/config/caixa', replace: true, children: 'Ligar o Caixa', dataTestId: 'link' },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole('link', { name: 'Ligar o Caixa' }));
    await expect(canvas.getByTestId('router-last')).toHaveTextContent('replaced with /config/caixa');
  },
};

/** An outside address goes to the host's opener. */
export const ExternalGoesToTheOpener: Story = {
  args: { to: 'https://example.com', external: true, children: 'example.com', dataTestId: 'link' },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole('link', { name: 'example.com' }));
    await expect(canvas.getByTestId('router-last')).toHaveTextContent('opened https://example.com');
  },
};

/** On the web the anchor carries the host's href, so a modified click and "copy link" keep working. */
export const AnchorCarriesTheHostHref: Story = {
  tags: ['native-skip'],
  args: { to: '/config/caixa', children: 'Ligar o Caixa', dataTestId: 'link' },
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByTestId('link')).toHaveAttribute('href', '/app/config/caixa');
  },
};
