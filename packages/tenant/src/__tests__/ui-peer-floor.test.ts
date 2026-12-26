import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const MANIFEST = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'package.json');

// The network switcher's Enter (the return key on a device) relies on Input onSubmit, first shipped in @12-apps/ui 6.239.0.
const INPUT_ON_SUBMIT_RELEASE: readonly number[] = [6, 239, 0];

type Manifest = { peerDependencies?: Record<string, string> };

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
    const manifest = JSON.parse(readFileSync(MANIFEST, 'utf8')) as Manifest;
    const range = manifest.peerDependencies?.['@12-apps/ui'];
    expect(range).toBeDefined();
    const floor = floorOf(range ?? '');
    expect(floor, `peer range "${range}" is not a >=x.y.z floor`).not.toBeNull();
    expect(
      compare(floor ?? [0, 0, 0], INPUT_ON_SUBMIT_RELEASE),
      `peer floor ${range} admits a ui with no Input onSubmit`,
    ).toBeGreaterThanOrEqual(0);
  });
});
