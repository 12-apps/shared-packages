import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { UiProvider } from '@12-apps/ui/provider';
import { Text } from '@12-apps/ui/typography/Text';

import { AttentionCollapseSpot, AttentionFoldedEmpty } from '../react/attention-collapsible';
import { AttentionDock } from '../react/attention-dock';

import { Finger } from './finger';

/** The folded mode's small pieces on a device, in the dock that carries them. */
const WORDS = { tab: () => 'Nothing waits', collapse: 'Fold the button', empty: 'Nothing to see' };
const AT = [340, 700] as const;

function mount(below?: boolean, hidden = false) {
  const onMove = vi.fn();
  const onCollapse = vi.fn();
  render(
    <UiProvider>
      <AttentionDock position={null} onMove={onMove}>
        {below === undefined ? (
          <AttentionFoldedEmpty words={WORDS} onCollapse={onCollapse} />
        ) : (
          <AttentionCollapseSpot label={WORDS.collapse} below={below} hidden={hidden} onCollapse={onCollapse}>
            <Text>The button</Text>
          </AttentionCollapseSpot>
        )}
      </AttentionDock>
    </UiProvider>,
  );
  return { onMove, onCollapse, finger: new Finger() };
}

const fold = (): HTMLElement => screen.getByRole('button', { name: WORDS.collapse });

describe('the fold control on a device', () => {
  it('draws the "−" as a white disc of 40, and the note beside it as a status', () => {
    mount();
    expect(getComputedStyle(fold())).toMatchObject({ width: '40px', height: '40px', backgroundColor: 'rgb(255, 255, 255)' });
    expect(fold().querySelectorAll('path')).toHaveLength(1);
    expect(screen.getByRole('status').textContent).toBe(WORDS.empty);
    expect(getComputedStyle(screen.getByRole('status')).backgroundColor).toBe('rgb(255, 255, 255)');
  });

  it('folds on a tap, also the tap right after a flick of the dock', () => {
    const { onMove, onCollapse, finger } = mount();
    finger.tap(fold(), AT);
    expect(onCollapse).toHaveBeenCalledTimes(1);
    finger.drag(screen.getByRole('status'), AT, [60, 330]);
    expect(onMove).toHaveBeenCalledTimes(1);
    finger.tap(fold(), AT);
    expect(onCollapse).toHaveBeenCalledTimes(2);
  });

  it.each([
    [true, 'top'],
    [false, 'bottom'],
  ] as const)('hangs off the button, below it: %s', (below, edge) => {
    mount(below);
    expect(getComputedStyle(screen.getByTestId('attention-collapse-spot'))[edge]).toBe('100%');
    expect(fold()).toBeTruthy();
  });

  it('is left out while the list hangs off the same side', () => {
    mount(true, true);
    expect(screen.queryAllByRole('button')).toHaveLength(0);
    expect(screen.getByText('The button')).toBeTruthy();
  });
});
