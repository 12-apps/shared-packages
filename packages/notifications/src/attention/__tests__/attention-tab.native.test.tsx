import { render, screen } from '@testing-library/react';
import { beforeAll, describe, expect, it, vi } from 'vitest';

import { UiProvider } from '@12-apps/ui/provider';

import { AttentionTab, type AttentionTabProps } from '../react/attention-tab';

import { Finger } from './finger';

/** The folded tab on a device. */
beforeAll(() => {
  // jsdom lays nothing out, so the screen a device reports has to be given.
  Object.defineProperty(document.documentElement, 'clientWidth', { configurable: true, value: 400 });
  Object.defineProperty(document.documentElement, 'clientHeight', { configurable: true, value: 800 });
  window.dispatchEvent(new Event('resize'));
});

const LABEL = '2 alerts waiting';

function mount(props: Partial<AttentionTabProps> = {}) {
  const onMove = vi.fn();
  const onExpand = vi.fn();
  render(
    <UiProvider>
      <AttentionTab count={2} worst="late" pulse="still" label={LABEL} zIndex={1150} onMove={onMove} onExpand={onExpand} {...props} />
    </UiProvider>,
  );
  return { onMove, onExpand, finger: new Finger() };
}

const tab = (): HTMLElement => screen.getByRole('button', { name: LABEL });

describe('the folded tab on a device', () => {
  it('draws the half disc flush with its edge, and the count on it', () => {
    mount();
    expect(getComputedStyle(tab())).toMatchObject({ width: '40px', height: '80px', borderTopLeftRadius: '40px', borderTopRightRadius: '0px' });
    expect(tab().textContent).toBe('2');
  });

  it('draws a bubble away from the edges, and no number when nothing waits', () => {
    mount({ count: 0, worst: null, spot: { side: 'left', x: 0.5, y: 0.5 } });
    expect(getComputedStyle(tab())).toMatchObject({ width: '44px', height: '44px', borderTopWidth: '1px' });
    expect(tab().textContent).toBe('');
  });

  it('opens on a tap', () => {
    const { onExpand, onMove, finger } = mount();
    finger.tap(tab(), [360, 400]);
    expect(onExpand).toHaveBeenCalledTimes(1);
    expect(onMove).not.toHaveBeenCalled();
  });

  it('goes where a drag lets it go, opening nothing', () => {
    const { onExpand, onMove, finger } = mount();
    finger.drag(tab(), [360, 400], [200, 300]);
    expect(onMove).toHaveBeenCalledTimes(1);
    expect(onMove.mock.calls[0]?.[0]).toMatchObject({ x: expect.any(Number), y: expect.any(Number) });
    expect(onExpand).not.toHaveBeenCalled();
  });
});
