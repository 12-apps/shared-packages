import { describe, expect, it } from 'vitest';

import packageJson from '../../package.json';

// The network switcher's Enter (the return key on a device) relies on Input onSubmit, first shipped in @12-apps/ui 6.239.0.
const INPUT_ON_SUBMIT_RELEASE: readonly number[] = [6, 239, 0];

// A refused archive is brought into view by Box revealKey (FUT-7314), which 6.267.0 does not have.
const BOX_REVEAL_KEY_RELEASE: readonly number[] = [6, 268, 0];

// The domains card on a device (FUT-9323) needs Chip wrapLabel, Box text.wrapAnywhere on the web, Box scrollMarginBottom,
// a Box revealKey that takes `align`, and the native Alert's action, none of which 6.271.0 has.
const DEVICE_DOMAINS_RELEASE: readonly number[] = [6, 272, 0];

// The total that leads the overview (FUT-9782) is a Text fitLine, which 6.283.0 does not have: it would wrap with no error.
const TEXT_FIT_LINE_RELEASE: readonly number[] = [6, 284, 0];

/** The lowest version a `>=x.y.z` range admits, or null for any other range shape. */
function floorOf(range: string): number[] | null {
  const match = /^>=\s*(\d+)\.(\d+)\.(\d+)$/.exec(range.trim());
  return match ? [Number(match[1]), Number(match[2]), Number(match[3])] : null;
}

function compare(a: readonly number[], b: readonly number[]): number {
  for (let i = 0; i < 3; i += 1) {
    const diff = (a[i] ?? 0) - (b[i] ?? 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

describe('tenant peer @12-apps/ui', () => {
  it('the ui peer floor is a release with Input onSubmit (6.239.0 or later)', () => {
    const peers: Record<string, string | undefined> = packageJson.peerDependencies;
    const range = peers['@12-apps/ui'];
    expect(range).toBeDefined();
    const floor = floorOf(range ?? '');
    expect(floor, `peer range "${range}" is not a >=x.y.z floor`).not.toBeNull();
    expect(
      compare(floor ?? [0, 0, 0], INPUT_ON_SUBMIT_RELEASE),
      `peer floor ${range} admits a ui with no Input onSubmit`,
    ).toBeGreaterThanOrEqual(0);
  });

  it('the ui peer floor is a release with Box revealKey (6.268.0 or later)', () => {
    const range = (packageJson.peerDependencies as Record<string, string | undefined>)['@12-apps/ui'];
    expect(compare(floorOf(range ?? '') ?? [0, 0, 0], BOX_REVEAL_KEY_RELEASE), `peer floor ${range} admits a ui with no Box revealKey`).toBeGreaterThanOrEqual(0);
  });

  it('the ui peer floor is a release with the pieces of the domains card on a device (6.272.0 or later)', () => {
    const range = (packageJson.peerDependencies as Record<string, string | undefined>)['@12-apps/ui'];
    expect(compare(floorOf(range ?? '') ?? [0, 0, 0], DEVICE_DOMAINS_RELEASE), `peer floor ${range} admits a ui with no Chip wrapLabel`).toBeGreaterThanOrEqual(0);
  });

  it('the ui peer floor is a release with Text fitLine (6.284.0 or later)', () => {
    const range = (packageJson.peerDependencies as Record<string, string | undefined>)['@12-apps/ui'];
    expect(compare(floorOf(range ?? '') ?? [0, 0, 0], TEXT_FIT_LINE_RELEASE), `peer floor ${range} admits a ui with no Text fitLine`).toBeGreaterThanOrEqual(0);
  });
});
