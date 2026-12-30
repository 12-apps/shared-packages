import type { Meta, StoryObj } from '@storybook/react-vite';
import { fn } from 'storybook/test';

import { Link } from './Link';
import { RecordingRouter } from './Link.stories.fixture';

const meta: Meta<typeof Link> = {
  title: 'Navigation/Link',
  component: Link,
  parameters: { layout: 'centered' },
  tags: ['autodocs'],
  // An explicit spy: Storybook's implicit action throws when a play calls it, and the click would then reach the browser.
  args: { onClick: fn() },
  decorators: [(Story) => <RecordingRouter><Story /></RecordingRouter>],
};

export default meta;
type Story = StoryObj<typeof meta>;

export const InApp: Story = {
  args: { to: '/settings', children: 'Open settings', dataTestId: 'link' },
};

export const External: Story = {
  args: { to: 'https://example.com', external: true, children: 'example.com', dataTestId: 'link' },
};

export const AsAButton: Story = {
  args: { to: '/settings', appearance: 'button', children: 'Open settings', dataTestId: 'link' },
};

/** `minTapHeight` on a text link: a 40px box to press, the words and their line where they were. */
export const TextTapHeight: Story = {
  args: { to: '/settings', minTapHeight: 40, children: 'Open settings', dataTestId: 'link' },
};

/** `underline`: read as a link without a pointer over it. */
export const Underlined: Story = {
  args: { to: '/settings', underline: true, children: 'Open settings', dataTestId: 'link' },
};

/** A label on several lines, each centred as a `<button>`'s. */
export const WrappedButton: Story = {
  args: { to: '/settings', appearance: 'button', children: 'Open the settings of this store', dataTestId: 'link' },
  decorators: [(Story) => <div style={{ width: 140 }}><Story /></div>],
};

/** `fullWidth`: a button link across its container, as the house `Button`. */
export const FullWidthButton: Story = {
  args: { to: '/settings', appearance: 'button', variant: 'outline', color: 'neutral', fullWidth: true, children: 'Open settings', dataTestId: 'link' },
  decorators: [(Story) => <div style={{ width: 320 }}><Story /></div>],
};

/** `wrapLabel`: a label too long for its button is read whole, on native too. */
export const WrapLabelButton: Story = {
  args: { to: '/settings', appearance: 'button', fullWidth: true, wrapLabel: true, children: 'Open the settings of this store', dataTestId: 'link' },
  decorators: [(Story) => <div style={{ width: 160 }}><Story /></div>],
};
