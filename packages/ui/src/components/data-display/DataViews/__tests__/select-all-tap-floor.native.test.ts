/**
 * One tap floor (FUT-8990), on native: the select-all strip's small box (38 px)
 * reaches the shared tap floor through its hitSlop, never a reach worked out by
 * hand. The floor is moved to 52 here, so a slop that went back to 1 fails.
 */
import { describe, expect, it, vi } from 'vitest';

import { SELECT_ALL_BOX_HIT_SLOP } from '../data-views-select-all-strip.native';

vi.mock('../../../../platform/tap-reach', () => ({
  TAP_FLOOR_PX: 52,
  tapReach: (size: number): number => Math.max(0, Math.ceil((52 - size) / 2)),
}));

describe('DataViews select-all strip (native): the box follows the shared tap floor', () => {
  it('reaches the floor from its 38 px box', () => {
    expect(38 + 2 * SELECT_ALL_BOX_HIT_SLOP).toBe(52);
  });
});
