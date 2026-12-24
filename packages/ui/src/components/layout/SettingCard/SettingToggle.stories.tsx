import Box from '@mui/material/Box/index.js';
import { ThemeProvider, createTheme, useTheme } from '@mui/material/styles/index.js';
import type { Meta, StoryObj } from '@storybook/react-vite';
import React, { useState } from 'react';
import { userEvent, within } from 'storybook/test';

import { EN_US_SETTING_SWITCH_COPY } from '../../../en-US';
import { Icon } from '../../../icons';
import { SettingToggle } from './SettingToggle';
import type { SettingToggleProps } from './SettingCard.types';

const meta: Meta<typeof SettingToggle> = {
  title: 'Layout/SettingToggle',
  component: SettingToggle,
  args: {
    copy: EN_US_SETTING_SWITCH_COPY,
    title: 'Two-step sign-in',
    summary: 'Ask for a code from your phone when signing in on a new device.',
    checked: false,
    onChange: () => undefined,
    dataTestId: 'two-step',
  },
  parameters: {
    layout: 'padded',
    docs: {
      description: {
        component:
          'A setting that is one switch. No edit state: flipping it saves at once. `onChange` may return a promise — the switch shows the new value with a spinner while it is pending, and flips back with the error if it rejects. `variant="row"` draws it flat, for a dependent row inside a `SettingGroup`.',
      },
    },
  },
  tags: ['autodocs', 'component:SettingToggle'],
  argTypes: {
    variant: { control: 'inline-radio', options: ['card', 'row'] },
    disabled: { control: 'boolean' },
    checked: { control: 'boolean' },
    color: {
      control: 'select',
      options: ['primary', 'secondary', 'success', 'warning', 'info', 'danger', 'neutral'],
    },
  },
  decorators: [
    (Story) => (
      <Box sx={{ maxWidth: 480 }}>
        <Story />
      </Box>
    ),
  ],
};

export default meta;
type Story = StoryObj<typeof meta>;

/** A host that owns `checked` and persists through `save`. */
function Persisted({
  save = () => new Promise((resolve) => setTimeout(resolve, 600)),
  initial = false,
  ...props
}: Partial<SettingToggleProps> & { save?: () => Promise<unknown>; initial?: boolean }): React.ReactElement {
  const [checked, setChecked] = useState(initial);
  return (
    <SettingToggle
      {...(meta.args as SettingToggleProps)}
      {...props}
      checked={checked}
      onChange={async (next) => {
        await save();
        setChecked(next);
      }}
    />
  );
}

export const Default: Story = { render: ({ color }) => <Persisted color={color} /> };

export const On: Story = { render: ({ color }) => <Persisted initial color={color} /> };

/** `color` names the on state's house colour — here for a brand whose primary would read as "danger". */
export const Colour: Story = { args: { color: 'success' }, render: ({ color }) => <Persisted initial color={color} /> };

export const WithIcon: Story = { render: ({ color }) => <Persisted color={color} icon={<Icon name="Info" size="sm" />} /> };

/** Flipped and still saving: the new value, a spinner, "Saving…" announced. */
export const Saving: Story = {
  render: ({ color }) => <Persisted color={color} save={() => new Promise(() => undefined)} />,
  play: async ({ canvasElement }) => {
    await userEvent.click(within(canvasElement).getByTestId('two-step-switch'));
  },
};

/** The save rejected: the switch is back where it was, with the error under it. */
export const SaveRejected: Story = {
  render: ({ color }) => <Persisted color={color} save={() => Promise.reject(new Error('offline'))} />,
  play: async ({ canvasElement }) => {
    await userEvent.click(within(canvasElement).getByTestId('two-step-switch'));
  },
};

export const Disabled: Story = { render: ({ color }) => <Persisted disabled initial color={color} /> };

/** `variant="row"`: the same content with no surface, stacked. */
export const Rows: Story = {
  render: ({ color }) => (
    <Box>
      <Persisted variant="row" color={color} title="Product news" summary="A monthly e-mail about new features." dataTestId="row-news" />
      <Persisted variant="row" color={color} title="Tips" summary="Short hints while you work." initial dataTestId="row-tips" />
    </Box>
  ),
};

export const LongContent: Story = {
  render: ({ color }) => (
    <Persisted
      color={color}
      title="Require a second step every time anyone signs in from a device this account has never used before"
      summary="A code is sent to the phone on file. Without it, the sign-in is refused and the account owner is told by e-mail, with the device, the browser, the approximate place and the time."
    />
  ),
};

/**
 * A host whose PAGE is tinted while its cards stay on `background.paper`: a
 * warm cream by day, a deep red by night. Only the page changes, so the
 * paper-only story above still shows the library's own look.
 */
function TintedPage({ children }: React.PropsWithChildren): React.ReactElement {
  // The hook, not a theme function: the native Storybook mounts no MUI theme, and there it answers MUI's own light one.
  const outer = useTheme();
  const tint = outer.palette.mode === 'dark' ? '#5e1113' : '#fdf8f2';
  return <ThemeProvider theme={createTheme(outer, { palette: { background: { default: tint } } })}>{children}</ThemeProvider>;
}

/** The toggle's OFF track, on the card (`background.paper`) and flat on the page (`background.default`). */
function OnBothGrounds({ color }: Pick<SettingToggleProps, 'color'>): React.ReactElement {
  return (
    <Box data-testid="grounds" sx={{ bgcolor: 'background.default', p: 2, display: 'flex', flexDirection: 'column', gap: 2 }}>
      <Box data-testid="ground-paper" sx={{ bgcolor: 'background.paper', p: 2 }}>
        <Persisted color={color} title="On the card" summary="A card toggle on background.paper." dataTestId="paper-card" />
        <Persisted variant="row" color={color} title="A row on the card" summary="Flat, on background.paper." dataTestId="paper-row" />
      </Box>
      <Box data-testid="ground-page">
        <Persisted color={color} title="A card on the page" summary="Its own surface, on background.default." dataTestId="page-card" />
        <Persisted variant="row" color={color} title="A row on the page" summary="Flat, straight on background.default." dataTestId="page-row" />
      </Box>
    </Box>
  );
}

/** The stock theme: page and paper are one colour. */
export const Grounds: Story = { render: ({ color }) => <OnBothGrounds color={color} /> };

/** A tinted page under stock paper: the OFF track clears 3:1 on both grounds (FUT-6181). */
export const TintedPageGround: Story = {
  // native-skip: the tint is built from the web preview's MUI theme.
  tags: ['native-skip'],
  decorators: [
    (Story) => (
      <TintedPage>
        <Story />
      </TintedPage>
    ),
  ],
  render: ({ color }) => <OnBothGrounds color={color} />,
};
