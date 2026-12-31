import type { Meta, StoryObj } from '@storybook/react-vite';
import * as React from 'react';
import { Text, View } from 'react-native';
import { expect, fn, userEvent, waitFor, within } from 'storybook/test';

import { statusTone } from './SettingsLayout.base';
import type { SettingsNavItem } from './SettingsLayout.types.native';
import { SettingsSectionChips } from './SettingsSectionChips.native';
import { SettingsStatusMarker, SettingsStatusWord } from './SettingsStatusMarker.native';
import { useUiTheme } from '../../../provider/use-ui-theme.native';

/** The settings area's native pieces: the section strip, the status marker and its word. */
const meta: Meta<typeof SettingsSectionChips> = {
  title: 'Layout/SettingsLayout/Native',
  component: SettingsSectionChips,
  tags: ['test', 'component:SettingsLayout'],
};

export default meta;
type Story = StoryObj<typeof meta>;

const STATUSES = [
  { status: 'ok', label: 'On' },
  { status: 'off', label: 'Off' },
  { status: 'new', label: 'Not visited' },
  { status: 'attention', label: 'Pending: the tax number is missing', word: 'Pending' },
  { status: 'down', label: 'Stopped: the domain is not answering', word: 'Stopped' },
  { status: 'locked', label: 'Included in the Pro plan' },
] as const;

const sections: SettingsNavItem[] = [
  { id: 'profile', label: 'Business profile', status: 'ok', statusLabel: 'On' },
  { id: 'hours', label: 'Opening hours', status: 'off', statusLabel: 'Off' },
  { id: 'fiscal', label: 'Invoices', status: 'new', statusLabel: 'Not visited' },
  {
    id: 'address',
    label: 'Address',
    status: 'attention',
    statusText: 'Pending',
    statusLabel: 'Pending: the tax number is missing',
  },
  { id: 'domain', label: 'Own domain', status: 'locked', statusLabel: 'Included in the Pro plan' },
  { id: 'team', label: 'Team' },
];

/** The strip of a phone, holding the open section as a host does. */
function OpenStrip({
  activeItemId,
  onSelectItem,
  ...props
}: React.ComponentProps<typeof SettingsSectionChips>): React.JSX.Element {
  const [open, setOpen] = React.useState(activeItemId);
  const select = (id: string): void => {
    setOpen(id);
    onSelectItem?.(id);
  };
  return (
    <View style={{ width: 320, maxWidth: '100%' }}>
      <SettingsSectionChips {...props} activeItemId={open} onSelectItem={select} />
    </View>
  );
}

/** Whether `chip` is whole inside the strip. */
function isInView(strip: HTMLElement, chip: HTMLElement): boolean {
  const [outer, inner] = [strip.getBoundingClientRect(), chip.getBoundingClientRect()];
  return inner.left >= outer.left - 1 && inner.right <= outer.right + 1;
}

const args = { items: sections, activeItemId: 'profile', ariaLabel: 'Sections', testIdPrefix: 'native-settings' };

export const Chips: Story = {
  args: { ...args, onSelectItem: fn() },
  render: (props) => <OpenStrip {...props} />,
  play: async ({ canvasElement, args: { onSelectItem } }) => {
    const canvas = within(canvasElement);
    const strip = canvas.getByRole('navigation', { name: 'Sections' });
    const address = canvas.getByRole('button', { name: 'Pending: the tax number is missing Address' });
    await expect(address.getBoundingClientRect().height).toBeGreaterThanOrEqual(44);
    await expect(isInView(strip, address)).toBe(false);
    await userEvent.click(address);
    await expect(onSelectItem).toHaveBeenCalledWith('address');
    await expect(address).toHaveAttribute('aria-current', 'page');
    await waitFor(() => expect(isInView(strip, address)).toBe(true));
  },
};

const downSections: SettingsNavItem[] = [
  { id: 'profile', label: 'Business profile', status: 'ok', statusLabel: 'On' },
  {
    id: 'domains',
    label: 'Domains',
    status: 'down',
    statusText: 'Stopped',
    statusLabel: 'Stopped: the domain is not answering',
  },
];

/** A section that stopped working: its chip wears the soft error wash, its red dot and its word, named in full. */
export const DownChip: Story = {
  args: { ...args, items: downSections },
  render: (props) => <OpenStrip {...props} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const chip = canvas.getByRole('button', { name: 'Stopped: the domain is not answering Domains' });
    await expect(within(chip).getByText('Stopped')).toBeVisible();
    await expect(chip.querySelector('[data-status="down"]')).not.toBeNull();
  },
};

/** The page opened at a section past the right edge: the strip starts with its chip in view. */
export const OpenedAtTheLast: Story = {
  args: { ...args, activeItemId: 'team' },
  render: (props) => <OpenStrip {...props} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const strip = canvas.getByRole('navigation', { name: 'Sections' });
    await waitFor(() => expect(isInView(strip, canvas.getByRole('button', { name: 'Team' }))).toBe(true));
  },
};

/** With an `href` alone a chip is a link: no `linkComponent` on native. */
export const LinkChips: Story = {
  args: { ...args, items: sections.map((item) => ({ ...item, href: `/settings/${item.id}` })) },
  render: (props) => <OpenStrip {...props} />,
  play: async ({ canvasElement }) => {
    const link = within(canvasElement).getByRole('link', { name: 'On Business profile' });
    await expect(link).toHaveAttribute('href', '/settings/profile');
    await expect(link).toHaveAttribute('aria-current', 'page');
  },
};

function MarkerList(): React.JSX.Element {
  const { palette } = useUiTheme();
  return (
    <View style={{ gap: 12, padding: 16, backgroundColor: palette.background.paper }}>
      {STATUSES.map(({ status, label, ...rest }) => (
        <View key={status} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <SettingsStatusMarker status={status} label={label} />
          <Text style={{ color: palette.text.primary }}>{status}</Text>
          {'word' in rest ? <SettingsStatusWord text={rest.word} separated tone={statusTone(status)} /> : null}
        </View>
      ))}
    </View>
  );
}

export const StatusMarkers: Story = {
  args,
  render: () => <MarkerList />,
  play: async ({ canvasElement }) => {
    const names = within(canvasElement)
      .getAllByRole('img')
      .map((mark) => mark.getAttribute('aria-label'));
    await expect(names).toEqual(STATUSES.map(({ label }) => label));
  },
};
