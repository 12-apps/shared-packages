/**
 * WHO DECIDES THE SIZE OF AN ALERT'S ICON, measured in a real browser: which
 * rule wins is a matter of specificity, and jsdom does not weigh it.
 *
 * The alert sizes its own glyph and nothing else. A rule on whatever sat in the
 * slot redrew an icon the caller had sized (FUT-7302). The slot is as tall as
 * its glyph, whatever the size, so the glyph stays on the first line.
 */
import WarningGlyph from '@mui/icons-material/Warning';
import Stack from '@mui/material/Stack/index.js';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, within } from 'storybook/test';

import { Alert } from './Alert';
import { Icon } from '../../../icons/Icon';

const meta: Meta<typeof Alert> = {
  title: 'Feedback/Alert/IconSize/Tests',
  component: Alert,
  // Reads MUI's class names and the web's px, which only the web renderer has.
  tags: ['test', 'component:Alert', 'native-skip'],
};

export default meta;
type Story = StoryObj<typeof Alert>;

/** A host that sizes the slot and has any svg follow it. */
const SLOT_OF_16 = { '& .MuiAlert-icon': { fontSize: 16, '& svg': { fontSize: 'inherit' } } } as const;

const CASES = [
  { id: 'own', px: 22, node: <Alert dataTestId="own" variant="warning" description="Own glyph" /> },
  { id: 'own-in-slot-of-16', px: 16, node: <Alert dataTestId="own-in-slot-of-16" variant="warning" description="Own glyph, slot of 16" sx={SLOT_OF_16} /> },
  { id: 'icon-sm', px: 20, node: <Alert dataTestId="icon-sm" variant="warning" icon={<Icon name="LockOutlined" size="sm" />} description="Icon sm" /> },
  { id: 'icon-lg', px: 32, node: <Alert dataTestId="icon-lg" variant="warning" icon={<Icon name="LockOutlined" size="lg" />} description="Icon lg" /> },
  { id: 'sx-16', px: 16, node: <Alert dataTestId="sx-16" variant="warning" icon={<WarningGlyph sx={{ fontSize: 16 }} />} description="sx 16" /> },
  { id: 'in-slot-of-16', px: 16, node: <Alert dataTestId="in-slot-of-16" variant="warning" icon={<WarningGlyph />} description="Slot of 16" sx={SLOT_OF_16} /> },
  { id: 'unsized', px: 24, node: <Alert dataTestId="unsized" variant="warning" icon={<WarningGlyph />} description="Not sized" /> },
] as const;

export const OnlyItsOwnGlyph: Story = {
  render: () => (
    <Stack spacing={2}>
      {CASES.map(({ id, node }) => (
        <div key={id}>{node}</div>
      ))}
    </Stack>
  ),
  play: async ({ canvasElement, step }) => {
    const canvas = within(canvasElement);
    for (const { id, px } of CASES) {
      await step(`${id} is drawn at ${px}px`, async () => {
        const glyph = canvas.getByTestId(id).querySelector('svg') as SVGElement;
        await expect(getComputedStyle(glyph).fontSize).toBe(`${px}px`);
        // A taller slot would push the glyph below the first line of the words.
        const slot = glyph.parentElement as HTMLElement;
        await expect(slot.getBoundingClientRect().height).toBeCloseTo(glyph.getBoundingClientRect().height, 1);
      });
    }
  },
};
