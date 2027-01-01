/** What the sound and vibration suites share, in a browser and on a phone: a queue and a host that announces it. */
import { render } from '@testing-library/react';

import type { AttentionEntry, AttentionSeverity } from '../core';
import { useAttentionAlerts, type AttentionSounds } from '../react/alerts';

export const entry = (id: string, severity: AttentionSeverity): AttentionEntry =>
  ({ item: { id }, severity }) as unknown as AttentionEntry;

const LOUD = { sound: 'all', vibration: 'all' } as const;

function Alerts({ entries, sounds }: { readonly entries: readonly AttentionEntry[]; readonly sounds?: AttentionSounds }): null {
  useAttentionAlerts(entries, LOUD, sounds);
  return null;
}

/** An empty queue on screen; `arrive` puts items in it, which is what rings. */
export function openQueue(sounds?: AttentionSounds) {
  const view = render(<Alerts entries={[]} sounds={sounds} />);
  return {
    arrive: (...entries: AttentionEntry[]): void => view.rerender(<Alerts entries={entries} sounds={sounds} />),
    unmount: view.unmount,
  };
}

/** A host's player that is an object with state: `play` only works called on it. */
export class OwnPlayer {
  readonly heard: string[] = [];
  play(severity: string): void {
    this.heard.push(severity);
  }
}
