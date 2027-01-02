import { render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { PortalHost } from '@12-apps/ui/utility/Portal';
import { UiProvider } from '@12-apps/ui/provider';

import { AttentionHost, createAttentionPreferences } from '../react/index.native';

import { bell, MESSAGES, NOW, registry, sample, views } from './attention-fixture';
import { Finger } from './finger';

/** The whole attention button, through the entry a device resolves. */
const WORDS = { tab: (count: number) => `Open ${count} alerts`, collapse: 'Fold the button', empty: 'Nothing to see' };
const AT = [340, 700] as const;

beforeEach(() => {
  // jsdom lays nothing out, and a list waits for what it hangs off to have a size: only the dock has one here.
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function boxOf(this: HTMLElement) {
    return this.dataset.testid === 'attention-dock' ? new DOMRect(300, 600, 88, 64) : new DOMRect(0, 0, 0, 0);
  });
});

afterEach(() => {
  vi.restoreAllMocks();
});

function mount(collapsed?: typeof WORDS) {
  const preferences = createAttentionPreferences({ storageKey: `host:${expect.getState().currentTestName ?? ''}` });
  render(
    <UiProvider>
      <PortalHost>
        <AttentionHost
          registry={registry}
          views={views}
          items={[bell('12', 7), sample('7', 3)]}
          now={NOW}
          messages={MESSAGES}
          preferences={preferences}
          collapsed={collapsed}
        />
      </PortalHost>
    </UiProvider>,
  );
  return { preferences, finger: new Finger() };
}

const control = (name: string | RegExp): HTMLElement => screen.getByRole('button', { name });

describe('the attention button on a device', () => {
  it('opens from the tab, and folds back with the "−"', () => {
    const { finger } = mount(WORDS);
    finger.tap(control('Open 2 alerts'), AT);
    expect(control(/^Next: Room 12/).textContent).toBe('7 min');
    finger.tap(control(WORDS.collapse), AT);
    expect(control('Open 2 alerts')).toBeTruthy();
  });

  it("opens the head's sheet on a tap", () => {
    const { finger } = mount();
    finger.tap(control(/^Next: Room 12/), AT);
    expect(screen.getByRole('dialog', { name: 'Room 12' })).toBeTruthy();
  });

  it('hangs the list of the others off the dock, which is what has a size', async () => {
    const { finger } = mount();
    finger.tap(control(/^See 1 more/), AT);
    await waitFor(() => expect(screen.getByTestId('attention-others-7')).toBeTruthy());
    expect(control(/^See 1 more/).getAttribute('aria-expanded')).toBe('true');
  });

  it('keeps where a drag lets the dock go', () => {
    const mounted = mount();
    mounted.finger.drag(control(/^Next: Room 12/), AT, [60, 330]);
    const kept = mounted.preferences.read().dock;
    expect(kept).toMatchObject({ side: expect.any(String), y: expect.any(Number) });
    expect(screen.queryAllByRole('dialog')).toHaveLength(0);
  });
});
