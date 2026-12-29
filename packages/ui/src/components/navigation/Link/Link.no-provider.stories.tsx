import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, within } from 'storybook/test';

import { Link } from './Link';

/**
 * A `Link` on a page outside the app's router. Web only: the native Storybook
 * mounts a router around every story, and a device has no address bar; its
 * proof is `Link.no-provider.native.test.tsx`.
 */
const meta: Meta<typeof Link> = {
  title: 'Navigation/Link/No Provider',
  component: Link,
  parameters: { layout: 'centered' },
  tags: ['autodocs', 'test', 'native-skip'],
  args: { onClick: fn() },
};

export default meta;
type Story = StoryObj<typeof meta>;

/** A plain anchor on `to`, and the click is the browser's. The play stops it there, so the story stays on the page. */
export const PlainAnchor: Story = {
  args: { to: '/settings', children: 'Open settings', dataTestId: 'link' },
  play: async ({ args, canvasElement }) => {
    const link = within(canvasElement).getByRole('link', { name: 'Open settings' });
    await expect(link).toHaveAttribute('href', '/settings');
    let followed = false;
    const stop = (event: MouseEvent) => {
      followed = !event.defaultPrevented;
      event.preventDefault();
    };
    window.addEventListener('click', stop, { once: true });
    await userEvent.click(link);
    await expect(followed).toBe(true);
    await expect(args.onClick).toHaveBeenCalledTimes(1);
  },
};

export const External: Story = {
  args: { to: 'https://example.com', external: true, appearance: 'button', children: 'example.com' },
};
