import { renderHook } from '@testing-library/react';
import { expect, it } from 'vitest';

import { useReveal } from './useReveal';
import { followBlock, revealBlock } from '../../../utils/reveal-block';

it('hands the page its own revealBlock and followBlock, the same ones at each render', () => {
  const { result, rerender } = renderHook(() => useReveal());
  const first = result.current;
  expect(first).toEqual({ revealBlock, followBlock });
  rerender();
  expect(result.current).toBe(first);
});
