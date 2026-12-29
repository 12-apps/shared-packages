import { describe, expect, it } from 'vitest';

import { nativeBoxLayout } from './box-layout';

describe('Box position static (native)', () => {
  it('is drawn in its own place, with no offset to shift it', () => {
    const drawn = nativeBoxLayout({ position: 'static', top: 12, bottom: -1, zIndex: 1 });
    expect(drawn).toEqual({ zIndex: 1 });
  });
});
