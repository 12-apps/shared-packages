import type { Meta, StoryObj } from '@storybook/react-vite';
import * as React from 'react';
import { expect, userEvent, waitFor, within } from 'storybook/test';

import { Button } from '../../form/Button';
import { Box } from '../../layout/Box';
import { Text } from '../../typography/Text';
import { PullRefresh } from './index';
import { LABELS, pullTracker, THRESHOLD } from './PullRefresh.fixtures';

/**
 * The pull in a real browser: touches, the computed transform and the page's own
 * scroll. `native-skip`, because react-native-web's `RefreshControl` drops
 * `onRefresh`: the native build has no pull in a browser.
 */
const meta: Meta<typeof PullRefresh> = {
  title: 'Utility/PullRefresh/Tests',
  component: PullRefresh,
  parameters: { layout: 'fullscreen' },
  tags: ['autodocs', 'test', 'native-skip', 'component:PullRefresh'],
};

export default meta;
type Story = StoryObj<typeof meta>;

function Page() {
  const [refreshes, setRefreshes] = React.useState(0);
  const [refreshing, setRefreshing] = React.useState(false);
  const [enabled, setEnabled] = React.useState(true);
  const [tracker] = React.useState(pullTracker);
  return (
    <PullRefresh
      enabled={enabled}
      refreshing={refreshing}
      onRefresh={() => {
        setRefreshes((count) => count + 1);
        setRefreshing(true);
      }}
      labels={LABELS}
      tracker={tracker}
      thresholdPx={THRESHOLD}
      canStart={(target) => !(target instanceof Element && target.closest('[data-testid="inner"]'))}
      indicatorTestId="chip"
    >
      <Box direction="column" gap={2} p={2} height={320}>
        <Text as="p">{`Refreshed ${refreshes}`}</Text>
        <Box height={80} scroll dataTestId="inner">
          <Text as="p">Inner list</Text>
        </Box>
        <Button onClick={() => setRefreshing(false)}>
          End
        </Button>
        <Button onClick={() => setEnabled((on) => !on)}>
          Toggle
        </Button>
      </Box>
    </PullRefresh>
  );
}

/** One finger on `target`, at `y`; answers whether the page may still scroll. */
function touch(type: 'touchstart' | 'touchmove' | 'touchend', target: Element, y = 0): boolean {
  const point = new Touch({ identifier: 1, target, clientX: 100, clientY: y });
  const touches = type === 'touchend' ? [] : [point];
  return target.dispatchEvent(new TouchEvent(type, { bubbles: true, cancelable: true, touches, changedTouches: [point] }));
}

const settled = (chip: HTMLElement): Promise<Animation[]> => Promise.all(chip.getAnimations().map((animation) => animation.finished));

export const PullsAndRefreshes: Story = {
  render: () => <Page />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const page = await canvas.findByText('Refreshed 0');
    const chip = await canvas.findByTestId('chip');

    await expect(getComputedStyle(chip).opacity).toBe('0');
    await expect(chip.getBoundingClientRect().bottom).toBeLessThanOrEqual(0);
    await expect(getComputedStyle(document.body).overscrollBehaviorY).toBe('contain');

    touch('touchstart', page);
    await expect(touch('touchmove', page, THRESHOLD / 2)).toBe(false);
    await waitFor(() => expect(chip).toHaveAttribute('data-phase', 'pulling'));
    await expect(Math.round(chip.getBoundingClientRect().bottom)).toBe(THRESHOLD / 2);
    touch('touchmove', page, THRESHOLD);
    await waitFor(() => expect(chip).toHaveAttribute('data-phase', 'armed'));
    await expect(canvas.getByRole('status')).toHaveTextContent(LABELS.armed);

    touch('touchend', page);
    await waitFor(() => expect(page).toHaveTextContent('Refreshed 1'));
    await expect(chip).toHaveAttribute('data-phase', 'refreshing');

    // A second pull while the first refresh runs.
    touch('touchstart', page);
    await expect(touch('touchmove', page, THRESHOLD)).toBe(true);
    touch('touchend', page);
    await expect(page).toHaveTextContent('Refreshed 1');

    await userEvent.click(canvas.getByText('End'));
    await waitFor(() => expect(chip).toHaveAttribute('data-phase', 'idle'));
    await settled(chip);
    await expect(getComputedStyle(chip).opacity).toBe('0');
  },
};

/** The chip grows with the reader's text and the distance does not: at 200% it still rests whole on the screen. */
export const RestsWholeAtAnyTextSize: Story = {
  render: () => (
    <PullRefresh refreshing onRefresh={() => undefined} labels={LABELS} tracker={pullTracker()} thresholdPx={THRESHOLD} canStart={() => true} indicatorTestId="chip">
      <Text as="p">Orders</Text>
    </PullRefresh>
  ),
  play: async ({ canvasElement }) => {
    const chip = await within(canvasElement).findByTestId('chip');
    await waitFor(() => expect(chip.style.getPropertyValue('--pwa-ptr-y')).toBe(`${THRESHOLD}px`));
    const root = document.documentElement;
    const textSize = root.style.fontSize;
    try {
      // [text size, chip, its top]: 60px less its height, never above the screen.
      for (const [scale, size, top] of [['100%', 36, 24], ['150%', 54, 6], ['200%', 72, 0]] as const) {
        root.style.fontSize = scale;
        await settled(chip);
        const box = chip.getBoundingClientRect();
        await expect(Math.round(box.height), scale).toBe(size);
        await expect(Math.round(box.top), scale).toBe(top);
      }
    } finally {
      root.style.fontSize = textSize;
    }
  },
};

export const LeavesAnInnerScrollerAndATurnedOffPullAlone: Story = {
  render: () => <Page />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const inner = await canvas.findByText('Inner list');
    touch('touchstart', inner);
    await expect(touch('touchmove', inner, THRESHOLD)).toBe(true);
    touch('touchend', inner);

    const page = canvas.getByText('Refreshed 0');
    touch('touchstart', page);
    touch('touchmove', page, THRESHOLD);
    await userEvent.click(canvas.getByText('Toggle'));
    await waitFor(() => expect(canvas.queryByTestId('chip')).toBeNull());
    touch('touchend', page);
    await userEvent.click(canvas.getByText('Toggle'));
    await expect(await canvas.findByTestId('chip')).toHaveAttribute('data-phase', 'idle');
    await expect(page).toHaveTextContent('Refreshed 0');
  },
};
