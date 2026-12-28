/**
 * The native resolver cannot import `tokens/surfaces` (it types itself on
 * MUI's theme), so it carries its own copy of the soft-signal figure. This
 * keeps the copy equal to the web's.
 */
import { describe, expect, it } from 'vitest';

import { SOFT_SIGNAL_OPACITY } from '../../../../tokens/surfaces';
import { SEQUENCE_METRICS } from '../SequenceResolver.metrics';

describe('the resolver soft-signal opacity', () => {
  it("is the web's soft-signal figure", () => {
    expect(SEQUENCE_METRICS.softSignalOpacity).toBe(SOFT_SIGNAL_OPACITY);
  });
});
