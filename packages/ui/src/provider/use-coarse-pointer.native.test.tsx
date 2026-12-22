import { renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { useCoarsePointer } from './use-coarse-pointer.native';
import { useCoarsePointer as exported } from './index.native';

describe('useCoarsePointer (native)', () => {
  it('is always true: a device app is driven by a finger', () => {
    expect(renderHook(useCoarsePointer).result.current).toBe(true);
  });

  it('is what the provider entry exports', () => {
    expect(exported).toBe(useCoarsePointer);
  });
});
