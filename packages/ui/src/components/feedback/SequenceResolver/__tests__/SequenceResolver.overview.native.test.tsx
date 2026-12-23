/**
 * The native resolver's "Ver todos" overview, and `done: null` closing at the
 * end of the run: the overview replaces the step inside the same dialog and
 * keeps it alive under it; the close-at-end run calls `onClose` once and the
 * native dialog is gone at once (it has no exit animation).
 */
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { StrictMode, useState } from 'react';
import { Text, TextInput, View } from 'react-native';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { SequenceResolver } from '../SequenceResolver.native';
import type { SequenceOverview, SequenceStepApi } from '../SequenceResolver.types.native';
import { click, escape, LABELS, P, renderResolver, saveStep, stepLabel, type Problem } from './sequence-native.fixture';

afterEach(() => {
  cleanup();
});

const LATE_A = P('late-a', 'Atrasado');
const AWAY = P('away', 'Avisou que não vai');
const LATE_B = P('late-b', 'Atrasado');
const QUEUE = [LATE_A, AWAY, LATE_B];

const overview = (onPick = vi.fn()): SequenceOverview => ({
  label: (total) => `Ver todos (${total})`,
  title: '3 problemas a resolver',
  categories: [
    { label: 'Atrasado · 2', description: 'Item late-a, Item late-b', count: 2, keys: ['late-a', 'late-b'] },
    { label: 'Avisou que não vai · 1', description: 'Item away', count: 1, keys: ['away'], onPick },
  ],
  pickLabel: 'Resolver',
  continueLabel: 'Continuar em sequência',
});

const nameOfDialog = (): string => {
  const id = screen.getByRole('dialog').getAttribute('aria-labelledby') ?? '';
  return document.getElementById(id)?.textContent ?? '';
};

/** A step with its own state: what the person typed, not yet answered. */
function HalfFilled({ api, name }: { api: SequenceStepApi<string>; name: string }): React.JSX.Element {
  const [reason, setReason] = useState('');
  return (
    <View>
      <Text {...api.titleProps} testID={`title-${name}`}>
        {name}
      </Text>
      <TextInput testID="reason" value={reason} onChangeText={setReason} aria-label="Motivo" />
    </View>
  );
}

describe('Ver todos (native)', () => {
  it("shows with the run's total in the header, and is absent with a single problem", async () => {
    renderResolver({ queue: QUEUE, overview: overview() });
    expect(screen.getByTestId('sr-see-all').textContent).toBe('Ver todos (3)');
    cleanup();
    renderResolver({ queue: [LATE_A], overview: overview() });
    await waitFor(() => expect(screen.queryByTestId('sr-see-all')).toBeNull());
  });

  it("draws Back and \"Ver todos\" as the web's header does: 14px type, 8px each side, the 44px target on a phone", () => {
    renderResolver({ queue: QUEUE, overview: overview() });
    click('sr-see-all');
    click('sr-overview-pick-1');
    for (const id of ['sr-back', 'sr-see-all']) {
      const css = getComputedStyle(screen.getByTestId(id));
      expect([id, css.paddingLeft, css.paddingRight, css.minHeight]).toEqual([id, '8px', '8px', '44px']);
    }
    expect(getComputedStyle(screen.getByText('Ver todos (3)')).fontSize).toBe('14px');
  });

  it('replaces the step in the same dialog, named by its title, and gives the title focus', async () => {
    renderResolver({ queue: QUEUE, overview: overview() });
    click('sr-see-all');
    const shown = screen.getByTestId('sr-overview');
    expect(shown.textContent).toContain('Atrasado · 2');
    expect(shown.textContent).toContain('Avisou que não vai · 1');
    expect(nameOfDialog()).toBe('3 problemas a resolver');
    const ids = Array.from(screen.getByRole('dialog').querySelectorAll('[id]'), (node) => node.id);
    expect(new Set(ids).size).toBe(ids.length);
    const title = document.getElementById(screen.getByRole('dialog').getAttribute('aria-labelledby') ?? '');
    await waitFor(() => expect(document.activeElement).toBe(title));
    // Focus moved for the screen reader draws no ring, as the web's `outline: none`.
    expect(title && getComputedStyle(title).outlineWidth).toBe('0px');
    expect(screen.getByTestId('sr-overview-pick-0').getAttribute('aria-label')).toBe('Resolver: Atrasado · 2');
  });

  it('keeps a half-filled step hidden under it, and Continuar returns to it with focus on its title', async () => {
    renderResolver({
      queue: QUEUE,
      overview: overview(),
      renderStep: (item, api) => saveStep(item, api, { content: <HalfFilled api={api} name={item.name} /> }),
    });
    fireEvent.change(screen.getByTestId('reason'), { target: { value: 'trânsito' } });
    click('sr-see-all');
    const kept = screen.getByTestId('sr-step');
    expect(kept.getAttribute('aria-hidden')).toBe('true');
    expect(kept.style.display).toBe('none');
    click('sr-continue');
    await waitFor(() => expect((screen.getByTestId('reason') as HTMLInputElement).value).toBe('trânsito'));
    expect(screen.getByTestId('sr-step').getAttribute('aria-hidden')).toBeNull();
    expect(nameOfDialog()).toBe('Item late-a');
    await waitFor(() => expect(document.activeElement).toBe(screen.getByTestId('title-Item late-a')));
  });

  it("a pick jumps to that kind's first unanswered problem and calls its onPick", async () => {
    const onPick = vi.fn();
    renderResolver({ queue: QUEUE, overview: overview(onPick) });
    click('sr-see-all');
    click('sr-overview-pick-1');
    await waitFor(() => expect(onPick).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(screen.queryByTestId('sr-overview')).toBeNull());
    expect(screen.getByText('Item away')).toBeTruthy();
  });

  it('disables the pick of a kind with nothing left unanswered', async () => {
    renderResolver({ queue: QUEUE, overview: overview() });
    click('sr-see-all');
    click('sr-overview-pick-1');
    await waitFor(() => expect(screen.getByText('Item away')).toBeTruthy());
    click('sr-primary');
    await waitFor(() => expect(screen.getByText('Item late-b')).toBeTruthy());
    click('sr-see-all');
    await waitFor(() => expect(screen.getByTestId('sr-overview-pick-1').getAttribute('aria-disabled')).toBe('true'));
  });

  it("closes with the run's summary from the overview, by Escape too", () => {
    const { props } = renderResolver({ queue: QUEUE, overview: overview() });
    click('sr-see-all');
    escape();
    expect(props.onClose).toHaveBeenCalledWith({ resolved: 0, skipped: 0, total: 3, alsoResolved: 0 });
  });
});

describe('done: null (native)', () => {
  it('closes once with the summary when the last step is answered, and shows no end screen', async () => {
    const onClose = vi.fn();
    renderResolver({ onClose, queue: [P('a')], done: null });
    click('sr-primary');
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    expect(onClose).toHaveBeenCalledWith({ resolved: 1, skipped: 0, total: 1, alsoResolved: 0 });
    await waitFor(() => expect(screen.queryByTestId('sr-done')).toBeNull());
  });

  it('closes the dialog at once over its last step, and nothing in it answers twice', async () => {
    const onClose = vi.fn();
    const onSave = vi.fn();
    renderResolver({
      onClose,
      queue: [P('a'), P('b')],
      done: null,
      renderStep: (item, api) =>
        saveStep(item, api, {
          primary: {
            label: 'Salvar',
            onClick: () => {
              onSave();
              api.resolve(`salvo ${item.key}`);
            },
          },
        }),
    });
    click('sr-secondary');
    await waitFor(() => expect(stepLabel()).toBe('Problema 2 de 2 · Compra'));
    click('sr-primary');
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await act(async () => {
      await Promise.resolve();
    });
    expect(onSave).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  // StrictMode replays the mount's effects. Only the empty-queue case is driven
  // under it: react-native-web's Modal draws nothing under StrictMode in jsdom,
  // so no step inside one can be pressed (an upstream trait, not this component's).
  it('calls onClose once under StrictMode when it mounts open over an empty queue', async () => {
    const onClose = vi.fn();
    render(
      <StrictMode>
        <SequenceResolver<Problem, string>
          open
          onClose={onClose}
          queue={[]}
          renderStep={(item, api) => saveStep(item, api)}
          done={null}
          labels={LABELS}
          dataTestId="sr"
        />
      </StrictMode>,
    );
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    await act(async () => {
      await Promise.resolve();
    });
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
