import { describe, expect, it, vi } from 'vitest';

import { controlHandle, measurable } from './control-handle.native';

describe('controlHandle', () => {
  it('answers zeros while nothing in it can take the focus, so who asks is never left waiting', () => {
    const answer = vi.fn();
    const handle = controlHandle(() => null);
    handle.measureInWindow(answer);
    expect(answer).toHaveBeenCalledWith(0, 0, 0, 0);
    expect(handle.focus).not.toThrow();
  });
});

describe('measurable', () => {
  it('is the control when it can be measured, and nothing when it only takes the focus', () => {
    const handle = controlHandle(() => null);
    expect(measurable(handle)).toBe(handle);
    expect(measurable({ focus: vi.fn() })).toBeNull();
    expect(measurable(null)).toBeNull();
  });
});
