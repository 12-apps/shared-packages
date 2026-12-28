/** What a DEVICE is told and does: Back, VoiceOver's scrub, the reader's focus, and the busy Save. */
import { act, fireEvent, render, screen } from '@testing-library/react';
import * as React from 'react';
import { AccessibilityInfo, TextInput, View } from 'react-native';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { deferred } from './__tests__/deferred';
import { SettingCard } from './SettingCard.native';
import type { SettingCardProps } from './SettingCard.types.native';
import { SettingGrid } from './SettingGrid.native';
import { PT_BR_SETTING_CARD_COPY as COPY } from '../../../pt-BR';

type Drawn = Record<string, unknown>;
const { drawn, back } = vi.hoisted(() => ({ drawn: [] as Record<string, unknown>[], back: [] as (() => boolean)[] }));

vi.mock('react-native', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react-native')>();
  const recorded = (name: 'Pressable' | 'Text' | 'View' | 'ActivityIndicator') =>
    React.forwardRef<unknown, Drawn>((props, ref) => {
      drawn.push({ ...props, element: name });
      return React.createElement(actual[name] as React.ElementType, { ...props, ref });
    });
  return {
    ...actual,
    Platform: { ...actual.Platform, OS: 'ios' },
    PixelRatio: { ...actual.PixelRatio, get: () => 2 },
    Pressable: recorded('Pressable'),
    Text: recorded('Text'),
    View: recorded('View'),
    ActivityIndicator: recorded('ActivityIndicator'),
    AccessibilityInfo: {
      ...actual.AccessibilityInfo,
      sendAccessibilityEvent: vi.fn(),
      announceForAccessibilityWithOptions: vi.fn(),
    },
    BackHandler: {
      addEventListener: (_: string, listener: () => boolean) => {
        back.push(listener);
        return { remove: () => void back.splice(back.indexOf(listener), 1) };
      },
    },
  };
});

afterEach(() => {
  drawn.length = 0;
  vi.clearAllMocks();
  vi.restoreAllMocks();
});

const byId = (testID: string): Drawn | undefined => drawn.filter((props) => props.testID === testID).at(-1);
const press = async (testId: string): Promise<void> => {
  await act(async () => void fireEvent.click(screen.getByTestId(testId)));
};
/** As Android asks: the last to listen first, until one takes it. */
const pressBack = () => act(() => [...back].reverse().some((listener) => listener()));
const card = (testID: string, props: Partial<SettingCardProps> = {}) => (
  <SettingCard title="Fuso" copy={COPY} onSave={vi.fn()} testID={testID} {...props}>{props.children ?? null}</SettingCard>
);
const never = () => new Promise(() => undefined);
const stateOf = (testId: string) => screen.getByTestId(testId).getAttribute('data-state');

describe('an editable card on a device', () => {
  it('answers Back only while open, the card opened last first', async () => {
    render(<>{card('a')}{card('b')}</>);
    expect(back).toHaveLength(0);
    await press('b-edit');
    await press('a-edit');
    pressBack();
    expect([stateOf('a'), stateOf('b')]).toEqual(['closed', 'open']);
    pressBack();
    expect(stateOf('b')).toBe('closed');
    expect(back).toHaveLength(0);
  });

  it('takes Back while it saves, and does not close', async () => {
    const onCancel = vi.fn();
    render(card('a', { defaultOpen: true, onSave: never, onCancel }));
    await press('a-save');
    expect(back.at(-1)?.()).toBe(true);
    expect(stateOf('a')).toBe('open');
    expect(onCancel).not.toHaveBeenCalled();
  });

  it('cancels on VoiceOver`s scrub', async () => {
    render(card('a', { defaultOpen: true }));
    await act(async () => (byId('a-body')?.onAccessibilityEscape as () => void)());
    expect(stateOf('a')).toBe('closed');
  });

  it('keeps the view the scrub reaches, with no test id to keep it', () => {
    render(<SettingCard title="Fuso" copy={COPY} onSave={vi.fn()} defaultOpen>{null}</SettingCard>);
    const reached = drawn.filter((props) => props.onAccessibilityEscape);
    expect(reached.length).toBeGreaterThan(0);
    expect(reached.at(-1)).toMatchObject({ collapsable: false });
  });

  it('takes the reader to the title as it opens, and to Edit as it closes', async () => {
    render(card('a'));
    const sent = vi.mocked(AccessibilityInfo.sendAccessibilityEvent);
    await press('a-edit');
    expect(sent).toHaveBeenLastCalledWith(screen.getByTestId('a-title'), 'focus');
    await press('a-cancel');
    expect(sent).toHaveBeenLastCalledWith(screen.getByTestId('a-edit'), 'focus');
    expect(sent).toHaveBeenCalledTimes(2);
  });

  it('leaves the reader with a field the form gave the keyboard, whatever had it before', async () => {
    const focused = vi.spyOn(TextInput.State, 'currentlyFocusedField' as 'currentlyFocusedInput');
    focused.mockReturnValue('outside' as never);
    const Form = () => {
      React.useLayoutEffect(() => void focused.mockReturnValue('inside' as never), []);
      return null;
    };
    render(card('a', { children: <Form /> }));
    await press('a-edit');
    expect(AccessibilityInfo.sendAccessibilityEvent).not.toHaveBeenCalled();
  });

  it('takes the reader to the title though a field outside the card has the keyboard', async () => {
    vi.spyOn(TextInput.State, 'currentlyFocusedField' as 'currentlyFocusedInput').mockReturnValue('outside' as never);
    render(card('a'));
    await press('a-edit');
    expect(AccessibilityInfo.sendAccessibilityEvent).toHaveBeenLastCalledWith(screen.getByTestId('a-title'), 'focus');
  });

  it('says Save is busy, at 16 for the spinner, and speaks a failure outright', async () => {
    const save = deferred();
    render(card('a', { defaultOpen: true, onSave: () => save.promise }));
    expect(byId('a-save')).not.toHaveProperty('aria-busy', true);
    await press('a-save');
    expect(byId('a-save')).toMatchObject({ 'aria-busy': true });
    expect(drawn.filter((props) => props.element === 'ActivityIndicator').at(-1)).toMatchObject({ size: 16 });
    await act(async () => save.reject(new Error('x')));
    expect(byId('a-error')).toMatchObject({ role: 'alert', accessibilityLiveRegion: 'assertive' });
    expect(AccessibilityInfo.announceForAccessibilityWithOptions).toHaveBeenCalledWith(COPY.saveFailed, { queue: false });
  });
});

it('lays a grid out by the width `onLayout` says, less the pixel a device may round up by', () => {
  render(<SettingGrid testID="g">{[<View key="a" testID="a" />, <View key="b" />]}</SettingGrid>);
  const onLayout = byId('g-grid')?.onLayout as (event: object) => void;
  act(() => onLayout({ nativeEvent: { layout: { width: 656.5 } } }));
  expect(screen.getByTestId('a').parentElement).toHaveStyle({ width: '320px' });
});
