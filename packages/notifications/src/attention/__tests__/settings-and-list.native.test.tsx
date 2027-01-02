import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import * as React from 'react';
import type { GestureResponderEvent, PressableProps } from 'react-native';
import { describe, expect, it, vi } from 'vitest';

import { Box } from '@12-apps/ui/layout/Box';

import { AttentionPreferencesPanel } from '../react/attention-preferences';
import { AttentionQuickSettings } from '../react/attention-quick-settings';
import { createAttentionPreferences } from '../react/preferences';

import { MESSAGES, views } from './attention-fixture';
import { entry, Listed, settingsAndListCases } from './settings-and-list.cases';

/** A device's press names no element, where react-native-web hands over the browser's. */
vi.mock('react-native', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react-native')>();
  const Pressable = React.forwardRef<unknown, PressableProps>(function Pressable({ onPress, ...props }, ref) {
    const press = (event: GestureResponderEvent): void => onPress?.({ ...event, currentTarget: null, target: null } as never);
    return React.createElement(actual.Pressable as React.ElementType, { ...props, ref, ...(onPress ? { onPress: press } : {}) });
  });
  return { ...actual, Pressable };
});

const WORDS = MESSAGES.preferences;
const store = () => createAttentionPreferences({ storageKey: 'phone-look' });

describe('the attention list and settings on a phone', () => {
  settingsAndListCases({ chosen: 'aria-selected', vibrates: true });
});

describe('how the list and the settings stand on a phone', () => {
  const stands = (element: Element | null): string[] => {
    if (element === null) throw new Error('nothing is drawn there');
    const { flexDirection, gap } = getComputedStyle(element);
    return [flexDirection, gap];
  };

  it('stacks a row over its own actions, 4px apart', async () => {
    const acting = { ...views, sample: { ...views.sample, renderActions: () => <Box>call</Box> } };
    render(<Listed entries={[entry('a', 1, 'late')]} views={acting} />);
    expect(stands(await screen.findByRole('listitem'))).toEqual(['column', '4px']);
  });

  it('stacks the sections of the settings 16px apart', () => {
    render(<AttentionPreferencesPanel store={store()} messages={WORDS} />);
    expect(stands(screen.getByTestId('attention-preferences'))).toEqual(['column', '16px']);
  });

  it('lays an action in a row, so it is as wide as its words', () => {
    render(<AttentionPreferencesPanel store={store()} messages={WORDS} push={{ available: true, enabled: false, enable: vi.fn() }} />);
    expect(stands(screen.getByRole('button', { name: WORDS.push.enable }).parentElement)[0]).toBe('row');
  });

  it('holds the choices to the bell, though the press names no element', async () => {
    const rightEdge = vi.fn(() => 300);
    render(<AttentionQuickSettings store={store()} messages={WORDS} rightEdge={rightEdge} />);
    const bell = screen.getByTestId('attention-quick-settings');
    // jsdom lays nothing out, and a popover waits for an anchor that has a size.
    bell.getBoundingClientRect = () => new DOMRect(300, 10, 44, 44);
    fireEvent.click(bell);
    await waitFor(() => expect(rightEdge).toHaveBeenCalled());
    expect(rightEdge.mock.calls.every(([anchor]: unknown[]) => anchor === bell)).toBe(true);
  });
});
