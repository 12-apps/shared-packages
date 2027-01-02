import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { useState, type JSX } from 'react';
import { describe, expect, it, vi } from 'vitest';

import { Box } from '@12-apps/ui/layout/Box';

import type { AttentionEntry, AttentionSeverity } from '../core';
import { AttentionOthersList, type AttentionOthersListProps } from '../react/attention-others-list';
import { AttentionPreferencesPanel } from '../react/attention-preferences';
import { AttentionQuickSettings } from '../react/attention-quick-settings';
import { createAttentionPreferences, type AttentionPreferencesStore } from '../react/preferences';
import type { AttentionPushState } from '../react/preferences-parts';
import { attentionView } from '../react/views';

import { MESSAGES, registry, sample, views } from './attention-fixture';
import { hostStore } from './preferences-fixture';

const WORDS = MESSAGES.preferences;
const KEY = 'settings';

/** What a lane draws differently: a device has no `aria-pressed`, and says the chosen one as selected. */
interface Lane {
  readonly chosen: 'aria-pressed' | 'aria-selected';
  readonly vibrates: boolean;
}

export const entry = (id: string, minutes: number, severity: AttentionSeverity): AttentionEntry => {
  const kind = registry.kinds.find((each) => each.id === 'sample');
  if (kind === undefined) throw new Error('the fixture has no sample kind');
  return { item: sample(id, minutes), kind, waitedMs: minutes * 60_000, severity, lap: 0, progress: 0 };
};

type ListGiven = Partial<Omit<AttentionOthersListProps, 'anchor'>>;

/** The list off a dock that is on the screen, as the host draws it. */
export function Listed(given: ListGiven): JSX.Element {
  const [dock, setDock] = useState<AttentionOthersListProps['anchor']>(null);
  return (
    <>
      <Box ref={setDock}>dock</Box>
      <AttentionOthersList
        side="right"
        entries={[]}
        views={views}
        messages={MESSAGES}
        onClose={vi.fn()}
        onPick={vi.fn()}
        {...given}
        anchor={dock}
      />
    </>
  );
}

const rows = (): HTMLElement[] => within(screen.getByRole('list')).getAllByRole('button');

function othersListCases(): void {
  it.each([1, 2, 9, 40])('draws %i rows in the order given, under its heading', async (count) => {
    const entries = Array.from({ length: count }, (_, at) => entry(`r${at}`, at + 1, 'calm'));
    render(<Listed entries={entries} />);
    expect(await screen.findByText(MESSAGES.othersTitle)).toBeTruthy();
    expect(rows().map((row) => row.getAttribute('aria-label'))).toEqual(
      entries.map((each, at) => `Room ${each.item.id}, Sample ready, ${at + 1} min, on time`),
    );
  });

  it('says each severity in words, and hands over the row pressed', async () => {
    const entries = [entry('a', 1, 'calm'), entry('b', 12, 'late'), entry('c', 30, 'spent')];
    const onPick = vi.fn();
    render(<Listed entries={entries} onPick={onPick} />);
    await screen.findByText(MESSAGES.othersTitle);
    expect(rows().map((row) => row.getAttribute('aria-label')?.split(', ').pop())).toEqual(['on time', 'late', 'very late']);
    fireEvent.click(screen.getByTestId('attention-others-b'));
    expect(onPick).toHaveBeenCalledExactlyOnceWith(entries[1]);
  });

  it('draws a name with no space to break at, and one with no words', async () => {
    const long = 'x'.repeat(300);
    const named = { ...views, sample: attentionView({ icon: null, describe: () => ({ title: long, what: '' }), onOpen: vi.fn() }) };
    render(<Listed entries={[entry('a', 1, 'late')]} views={named} />);
    expect(await screen.findByText(long)).toBeTruthy();
    expect(screen.getByRole('button', { name: `${long}, , 1 min, late` })).toBeTruthy();
  });

  it("keeps a row's own controls out of its button", async () => {
    const own = <Box data-testid="own-control">call</Box>;
    const acting = { ...views, sample: { ...views.sample, renderActions: () => own } };
    render(<Listed entries={[entry('a', 1, 'late')]} views={acting} />);
    const control = await screen.findByText('call');
    expect(screen.getByTestId('attention-others-a').contains(control)).toBe(false);
  });

  it('asks to close on Escape', async () => {
    const onClose = vi.fn();
    render(<Listed entries={[entry('a', 1, 'late')]} onClose={onClose} />);
    const heading = await screen.findByText(MESSAGES.othersTitle);
    fireEvent.keyDown(heading, { key: 'Escape' });
    fireEvent.keyUp(heading, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('draws nothing while nothing else waits', () => {
    render(<Listed />);
    expect(screen.queryAllByText(MESSAGES.othersTitle)).toHaveLength(0);
  });
}

const PUSH_ON: AttentionPushState = { available: true, enabled: true, enable: vi.fn(), test: vi.fn() };
const UNSUPPORTED: AttentionPushState = { available: false, enabled: false, enable: vi.fn() };

const newStore = (): AttentionPreferencesStore => createAttentionPreferences({ storageKey: KEY, storage: hostStore().storage });
const channel = (title: string): HTMLElement => screen.getByRole('radiogroup', { name: title });
const level = (title: string, name: RegExp): HTMLElement => within(channel(title)).getByRole('radio', { name });
const isOff = (control: HTMLElement): boolean =>
  (control as HTMLInputElement).disabled === true || control.getAttribute('aria-disabled') === 'true';
const isChosen = (control: HTMLElement): boolean =>
  (control as HTMLInputElement).checked === true || control.getAttribute('aria-checked') === 'true';

function panelCases(lane: Lane): void {
  it('heads each section and offers each channel its three levels', () => {
    render(<AttentionPreferencesPanel store={newStore()} messages={WORDS} push={PUSH_ON} />);
    expect(screen.getAllByRole('heading').map((heading) => heading.textContent)).toEqual([
      WORDS.sound.title,
      WORDS.vibration.title,
      WORDS.push.title,
      WORDS.position.title,
    ]);
    for (const { title } of [WORDS.sound, WORDS.vibration, WORDS.push]) {
      expect(within(channel(title)).getAllByRole('radio')).toHaveLength(3);
    }
  });

  it('writes the level pressed, and draws it chosen', () => {
    const store = newStore();
    render(<AttentionPreferencesPanel store={store} messages={WORDS} push={PUSH_ON} />);
    fireEvent.click(level(WORDS.sound.title, /Urgent only/));
    fireEvent.click(level(WORDS.push.title, /Everything/));
    expect(store.read()).toMatchObject({ sound: 'late', push: 'all' });
    expect(isChosen(level(WORDS.sound.title, /Urgent only/))).toBe(true);
    expect(isChosen(level(WORDS.sound.title, /^Off/))).toBe(false);
  });

  it('asks for permission where push is off, with only Off to choose', () => {
    const enable = vi.fn();
    render(<AttentionPreferencesPanel store={newStore()} messages={WORDS} push={{ available: true, enabled: false, enable }} />);
    fireEvent.click(screen.getByRole('button', { name: WORDS.push.enable }));
    expect(enable).toHaveBeenCalledTimes(1);
    expect([/^Off/, /Urgent only/, /Everything/].map((name) => isOff(level(WORDS.push.title, name)))).toEqual([false, true, true]);
    expect(screen.queryAllByText(WORDS.push.unavailable)).toHaveLength(0);
  });

  it('says so where the device takes no push, and asks for nothing', () => {
    render(<AttentionPreferencesPanel store={newStore()} messages={WORDS} push={UNSUPPORTED} />);
    expect(screen.getByText(WORDS.push.unavailable)).toBeTruthy();
    expect(screen.queryAllByRole('button', { name: WORDS.push.enable })).toHaveLength(0);
    expect(screen.queryAllByText(WORDS.vibration.unavailable)).toHaveLength(lane.vibrates ? 0 : 1);
  });

  it('sends a test, and brings a moved button back to its corner', async () => {
    const test = vi.fn();
    const store = newStore();
    store.write({ dock: { side: 'left', y: 0.5 } });
    render(<AttentionPreferencesPanel store={store} messages={WORDS} push={{ ...PUSH_ON, test }} />);
    fireEvent.click(screen.getByRole('button', { name: WORDS.push.test }));
    expect(test).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: WORDS.position.reset }));
    expect(store.read().dock).toBeNull();
    expect(screen.getByText(WORDS.position.resting)).toBeTruthy();
    await waitFor(() => expect(screen.queryByRole('button', { name: WORDS.position.reset })).toBeNull());
  });

  it('draws what somebody else writes, and the defaults from a broken value', () => {
    const { storage, land } = hostStore({ [KEY]: '{broken' });
    render(<AttentionPreferencesPanel store={createAttentionPreferences({ storageKey: KEY, storage })} messages={WORDS} />);
    expect(isChosen(level(WORDS.sound.title, /^Off/))).toBe(true);
    act(() => land(KEY, '{"sound":"all","vibration":"off","push":"off","dock":null}'));
    expect(isChosen(level(WORDS.sound.title, /Everything/))).toBe(true);
  });
}

const group = (title: string): HTMLElement => screen.getByRole('group', { name: title });
const part = (title: string, name: string): HTMLElement => within(group(title)).getByRole('button', { name });

function quickCases(lane: Lane): void {
  const open = async (push: AttentionPushState): Promise<AttentionPreferencesStore> => {
    const store = newStore();
    render(<AttentionQuickSettings store={store} messages={WORDS} push={push} />);
    fireEvent.click(screen.getByTestId('attention-quick-settings'));
    await waitFor(() => expect(group(WORDS.sound.shortTitle)).toBeTruthy());
    return store;
  };

  it('opens from the bell, which says what it is and whether it is open', async () => {
    render(<AttentionQuickSettings store={newStore()} messages={WORDS} />);
    const bell = screen.getByRole('button', { name: WORDS.quickLabel });
    expect(bell.getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryAllByRole('group', { name: WORDS.sound.shortTitle })).toHaveLength(0);
    fireEvent.click(bell);
    expect(await screen.findByRole('group', { name: WORDS.sound.shortTitle })).toBeTruthy();
    expect(bell.getAttribute('aria-expanded')).toBe('true');
  });

  it('writes the part pressed, and draws it chosen', async () => {
    const kept = await open(PUSH_ON);
    const { shortTitle, levels } = WORDS.sound;
    expect(part(shortTitle, levels.off).getAttribute(lane.chosen)).toBe('true');
    fireEvent.click(part(shortTitle, levels.all));
    expect(kept.read().sound).toBe('all');
    expect(part(shortTitle, levels.all).getAttribute(lane.chosen)).toBe('true');
    expect(part(shortTitle, levels.off).getAttribute(lane.chosen)).not.toBe('true');
  });

  it('holds off the levels this device cannot take, in the ink of a control that is off', async () => {
    const kept = await open(UNSUPPORTED);
    const { shortTitle, levels } = WORDS.push;
    const ink = (name: string): string => getComputedStyle(within(part(shortTitle, name)).getByText(name)).color;
    fireEvent.click(part(shortTitle, levels.all));
    expect(kept.read().push).toBe('off');
    expect([levels.off, levels.late, levels.all].map((name) => isOff(part(shortTitle, name)))).toEqual([false, true, true]);
    expect(ink(levels.all)).toBe(ink(levels.late));
    expect(ink(levels.all)).not.toBe(getComputedStyle(within(part(WORDS.sound.shortTitle, levels.all)).getByText(levels.all)).color);
    expect(screen.getByText(WORDS.push.unavailable)).toBeTruthy();
  });
}

/** The others list, the settings panel and the bell's choices (FUT-9324), the same on a screen of either kind. */
export function settingsAndListCases(lane: Lane): void {
  describe('the list of the others', othersListCases);
  describe('the settings panel', () => panelCases(lane));
  describe('the quick settings', () => quickCases(lane));
}
