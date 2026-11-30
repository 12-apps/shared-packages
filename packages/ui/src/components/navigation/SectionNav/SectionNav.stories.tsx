import AddIcon from '@mui/icons-material/Add';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import DashboardOutlinedIcon from '@mui/icons-material/DashboardOutlined';
import GridViewOutlinedIcon from '@mui/icons-material/GridViewOutlined';
import GroupsOutlinedIcon from '@mui/icons-material/GroupsOutlined';
import ReceiptLongOutlinedIcon from '@mui/icons-material/ReceiptLongOutlined';
import TableRestaurantOutlinedIcon from '@mui/icons-material/TableRestaurantOutlined';
import Box from '@mui/material/Box/index.js';
import type { Meta, StoryObj } from '@storybook/react-vite';
import React from 'react';

import { EN_US_SECTION_NAV_COPY } from '../../../en-US.navigation';

import { sxRem } from '../../../tokens/scales';

import { SectionNav } from './SectionNav';
import { RaisedActionButton } from './SectionNav.primary';
import { ACTIONS, DESTINATIONS, MORE, PAY_ALL, PRIMARY, PhoneFrame, RailFrame } from './__stories__/fixtures';

const meta: Meta<typeof SectionNav> = {
  title: 'Navigation/SectionNav',
  component: SectionNav,
  args: {
    layout: 'bar',
    label: 'Operations',
    destinations: DESTINATIONS,
    primary: PRIMARY,
    more: MORE,
    copy: EN_US_SECTION_NAV_COPY,
  },
  parameters: {
    layout: 'centered',
    docs: {
      description: {
        component:
          "A section's own navigation — the few screens one kind of work moves between. `bar` is a phone bottom bar: destinations, `more` as the last slot opening a sheet, and `primary` as a raised button in the middle opening its own sheet. `rail` is the wide-screen equivalent: a way back, the destinations, and every menu listed rather than folded. Every word, icon, href and count is the host's.",
      },
    },
  },
  tags: ['autodocs', 'component:SectionNav'],
  argTypes: {
    layout: { control: 'inline-radio', options: ['bar', 'rail'] },
  },
};

export default meta;
type Story = StoryObj<typeof meta>;

/** Four destinations and the raised action — the full phone bar. */
export const Bar: Story = {
  render: (args) => (
    <PhoneFrame>
      <SectionNav {...args} />
    </PhoneFrame>
  ),
};

/** A decision count (`badge`) and a quiet queue count (`quietBadge`) side by side, on a 320px bar. */
export const BarWithQuietBadge: Story = {
  args: {
    primary: undefined,
    more: undefined,
    destinations: [
      { id: 'floor', label: 'Floor', icon: <GridViewOutlinedIcon />, href: '#floor' },
      { id: 'board', label: 'Board', icon: <DashboardOutlinedIcon />, href: '#board', badge: 3, quietBadge: 12, active: true },
      { id: 'serve', label: 'Serve', icon: <TableRestaurantOutlinedIcon />, href: '#serve', quietBadge: 4 },
      { id: 'pay', label: 'Pay', icon: <ReceiptLongOutlinedIcon />, href: '#pay', badge: 99, quietBadge: 120 },
      { id: 'team', label: 'Team', icon: <GroupsOutlinedIcon />, href: '#team' },
    ],
  },
  render: (args) => (
    <Box sx={{ width: sxRem(320), height: sxRem(240), display: 'flex', flexDirection: 'column', border: 1, borderColor: 'divider' }}>
      <Box sx={{ flex: 1 }} />
      <SectionNav {...args} />
    </Box>
  ),
};

/** No primary action: the destinations and `more` share the row evenly. */
export const BarWithoutPrimary: Story = {
  args: { primary: undefined },
  render: (args) => (
    <PhoneFrame>
      <SectionNav {...args} />
    </PhoneFrame>
  ),
};

/**
 * A bar of VERBS: action slots (one disabled, one lit), a raised primary that
 * acts on tap with its label under it, and `more` as a sheet of actions.
 */
export const ActionBar: Story = {
  args: { label: 'Settle the bill', destinations: ACTIONS, primary: PAY_ALL },
  render: (args) => (
    <PhoneFrame>
      <SectionNav {...args} />
    </PhoneFrame>
  ),
};

/**
 * The same bar while its act cannot be done now: the raised primary is
 * `dimmed` — drawn as disabled, yet focusable, and a tap still reaches the
 * host, which says why.
 */
export const ActionBarDimmedPrimary: Story = {
  args: { label: 'Settle the bill', destinations: ACTIONS, primary: { ...PAY_ALL, dimmed: true } },
  render: (args) => (
    <PhoneFrame>
      <SectionNav {...args} />
    </PhoneFrame>
  ),
};

/** The wide-screen rail, with the way back out of the section. */
export const Rail: Story = {
  args: {
    layout: 'rail',
    heading: 'Operations',
    back: { label: 'Back', href: '#home', icon: <ArrowBackIcon /> },
  },
  render: (args) => (
    <RailFrame>
      <SectionNav {...args} />
    </RailFrame>
  ),
};

/**
 * The bar a host folds its chrome to (`compact`): icons only, 48px, the raised
 * button 40px. Every label is still the slot's name and its tooltip.
 */
export const BarCompact: Story = {
  args: { compact: true },
  render: (args) => (
    <PhoneFrame>
      <SectionNav {...args} />
    </PhoneFrame>
  ),
};

/** The compact bar on the narrowest phone, 320px wide. */
export const BarCompactNarrow: Story = {
  args: { compact: true },
  render: (args) => (
    <Box sx={{ width: sxRem(320), height: sxRem(568), display: 'flex', flexDirection: 'column', border: 1, borderColor: 'divider' }}>
      <Box sx={{ flex: 1 }} />
      <SectionNav {...args} />
    </Box>
  ),
};

/** The rail folded to its icons (`compact`), in the 64px column a host gives it. */
export const RailCompact: Story = {
  args: {
    layout: 'rail',
    compact: true,
    heading: 'Operations',
    back: { label: 'Back', href: '#home', icon: <ArrowBackIcon /> },
  },
  render: (args) => (
    <Box sx={{ width: sxRem(64), height: sxRem(560), border: 1, borderColor: 'divider' }}>
      <SectionNav {...args} />
    </Box>
  ),
};

/** The raised button alone, for a bar the host already draws. */
export const RaisedButtonInAHostBar: Story = {
  render: () => (
    <Box sx={{ width: sxRem(360), display: 'flex', alignItems: 'stretch', gap: 1, pt: 3, px: 1, pb: 1, borderTop: 1, borderColor: 'divider' }}>
      <Box sx={{ flex: 1, textAlign: 'center' }}>Menu</Box>
      <Box sx={{ flex: 1, textAlign: 'center' }}>Tab</Box>
      <RaisedActionButton label="Add" icon={<AddIcon />} onClick={() => undefined} />
      <Box sx={{ flex: 1, textAlign: 'center' }}>Call</Box>
      <Box sx={{ flex: 1, textAlign: 'center' }}>More</Box>
    </Box>
  ),
};
