import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, within } from 'storybook/test';

import { Link } from './Link';
import { RecordingRouter } from './Link.stories.fixture';

const meta: Meta<typeof Link> = {
  title: 'Navigation/Link/Tests',
  component: Link,
  parameters: { layout: 'centered' },
  tags: ['test'],
  // An explicit spy: Storybook's implicit action throws when a play calls it, and the click would then reach the browser.
  args: { onClick: fn() },
  decorators: [(Story) => <RecordingRouter><Story /></RecordingRouter>],
};

export default meta;
type Story = StoryObj<typeof meta>;

/** A press on an in-app link goes through the host router, not a page load. */
export const PressGoesThroughTheRouter: Story = {
  args: { to: '/settings', replace: true, children: 'Open settings', dataTestId: 'link' },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole('link', { name: 'Open settings' }));
    await expect(canvas.getByTestId('router-last')).toHaveTextContent('replaced with /settings');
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

/** An address that leaves the app, given as an in-app link, is inert: nothing moves. */
export const InAppSchemeIsInert: Story = {
  args: { to: 'https://example.com', children: 'Leaves the app', dataTestId: 'link' },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByTestId('link'));
    await expect(canvas.getByTestId('router-last')).toHaveTextContent('nowhere yet');
  },
};

/** On the web the anchor carries the host's href, so a modified click and "copy link" keep working. */
export const AnchorCarriesTheHostHref: Story = {
  tags: ['native-skip'],
  args: { to: '/settings', children: 'Open settings', dataTestId: 'link' },
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByTestId('link')).toHaveAttribute('href', '/app/settings');
  },
};
