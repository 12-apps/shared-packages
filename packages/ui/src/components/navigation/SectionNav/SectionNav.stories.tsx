import AddIcon from '@mui/icons-material/Add';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import Box from '@mui/material/Box/index.js';
import type { Meta, StoryObj } from '@storybook/react-vite';
import React from 'react';

import { EN_US_SECTION_NAV_COPY } from '../../../en-US.navigation';
import { PT_BR_SECTION_NAV_COPY } from '../../../pt-BR.navigation';

import { sxRem } from '../../../tokens/scales';

import { SectionNav } from './SectionNav';
import { RaisedActionButton } from './SectionNav.primary';
import {
  ACTIONS,
  ACTIONS_IN_EVERY_STATE,
  BarFrame,
  COUNTED_PLACES,
  LONG_PLACES,
  LONG_PRIMARY,
  PAY_ALL,
} from './__stories__/bar-fixtures';
import { DESTINATIONS, MORE, PRIMARY, PhoneFrame, RailFrame } from './__stories__/fixtures';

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
  // Its menus open sheets, which the native bar does not have.
  tags: ['native-skip'],
  render: (args) => (
    <PhoneFrame>
      <SectionNav {...args} />
    </PhoneFrame>
  ),
};

/** A decision count (`badge`) and a quiet queue count (`quietBadge`) side by side, on a 320px bar. */
export const BarWithQuietBadge: Story = {
  args: { primary: undefined, more: undefined, destinations: COUNTED_PLACES },
  // The frame is the whole 320px window, with none of the canvas's padding.
  parameters: { layout: 'fullscreen' },
  render: (args) => (
    <BarFrame width={320} height={320}>
      <SectionNav {...args} />
    </BarFrame>
  ),
};

/** No primary action: the destinations and `more` share the row evenly. */
export const BarWithoutPrimary: Story = {
  // `more` opens a sheet, which the native bar does not have.
  tags: ['native-skip'],
  args: { primary: undefined },
  render: (args) => (
    <PhoneFrame>
      <SectionNav {...args} />
    </PhoneFrame>
  ),
};

/**
 * A bar of VERBS: action slots (one dimmed, one lit) and a raised primary that
 * acts on tap with its label under it.
 */
export const ActionBar: Story = {
  args: { label: 'Settle the bill', destinations: ACTIONS, primary: PAY_ALL, more: undefined },
  render: (args) => (
    <BarFrame width={360} height={320}>
      <SectionNav {...args} />
    </BarFrame>
  ),
};

/**
 * The same bar while its act cannot be done now: the raised primary is
 * `dimmed` — drawn as disabled, yet focusable, and a tap still reaches the
 * host, which says why.
 */
export const ActionBarDimmedPrimary: Story = {
  args: { label: 'Settle the bill', destinations: ACTIONS, primary: { ...PAY_ALL, dimmed: true }, more: undefined },
  render: (args) => (
    <BarFrame width={360} height={320}>
      <SectionNav {...args} />
    </BarFrame>
  ),
};

/**
 * A slot that opens the host's own dialog: it says whether that is open in
 * place of being pressed, and has a longer name than its label.
 */
export const ActionBarOpensDialog: Story = {
  args: {
    label: 'Settle the bill',
    destinations: ACTIONS.map((action, index) =>
      index === 0
        ? { ...action, active: true, accessibleName: `${action.label}, opens the bill`, trackingName: 'bill', opens: { popup: 'dialog', open: true } }
        : action,
    ),
    primary: PAY_ALL,
    more: undefined,
  },
  render: (args) => (
    <BarFrame width={360} height={320}>
      <SectionNav {...args} />
    </BarFrame>
  ),
};

/** Slots that are live, `disabled`, `loading` and `dimmed`, with the raised action's own write in flight. */
export const ActionBarStates: Story = {
  args: {
    label: 'Settle the bill',
    destinations: ACTIONS_IN_EVERY_STATE,
    primary: { ...PAY_ALL, loading: true },
    more: undefined,
  },
  render: (args) => (
    <BarFrame width={360} height={320}>
      <SectionNav {...args} />
    </BarFrame>
  ),
};

/** Five slots at 320px whose labels do not fit: each one ends in an ellipsis inside its own slot. */
export const ActionBarLongLabels: Story = {
  args: { label: 'Turno', destinations: LONG_PLACES, primary: LONG_PRIMARY, more: undefined, copy: PT_BR_SECTION_NAV_COPY },
  // The frame is the whole 320px window, with none of the canvas's padding.
  parameters: { layout: 'fullscreen' },
  render: (args) => (
    <BarFrame width={320} height={320}>
      <SectionNav {...args} />
    </BarFrame>
  ),
};

/** The bar of verbs folded to its icons (`compact`), on the narrowest phone. */
export const ActionBarCompact: Story = {
  args: { compact: true, destinations: LONG_PLACES, primary: LONG_PRIMARY, more: undefined, copy: PT_BR_SECTION_NAV_COPY },
  // The frame is the whole 320px window, with none of the canvas's padding.
  parameters: { layout: 'fullscreen' },
  render: (args) => (
    <BarFrame width={320} height={320}>
      <SectionNav {...args} />
    </BarFrame>
  ),
};

/** The wide-screen rail, with the way back out of the section. */
export const Rail: Story = {
  // The rail is the web's alone: a device has no wide column to list it in.
  tags: ['native-skip'],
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
  // Its menus open sheets, which the native bar does not have.
  tags: ['native-skip'],
  args: { compact: true },
  render: (args) => (
    <PhoneFrame>
      <SectionNav {...args} />
    </PhoneFrame>
  ),
};

/** The compact bar on the narrowest phone, 320px wide. */
export const BarCompactNarrow: Story = {
  // Its menus open sheets, which the native bar does not have.
  tags: ['native-skip'],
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
  // The rail is the web's alone: a device has no wide column to list it in.
  tags: ['native-skip'],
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
  // The native bar draws its own raised button and does not export one.
  tags: ['native-skip'],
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
