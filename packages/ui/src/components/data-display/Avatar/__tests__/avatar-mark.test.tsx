/** The mark a chip reads to tell our `Avatar` from a caller's component (FUT-8232). */
import { describe, expect, it } from 'vitest';

import { Avatar } from '../Avatar';
import { isOurAvatar } from '../Avatar.mark';

describe("the Avatar's mark", () => {
  it('is on our Avatar', () => {
    expect(isOurAvatar(Avatar)).toBe(true);
  });

  it("is not on a caller's component that takes our name", () => {
    const Namesake = Object.assign(() => null, { displayName: 'Avatar' });
    expect(isOurAvatar(Namesake)).toBe(false);
  });

  it('is not on a wrapper that copies our statics: the mark is the component itself', () => {
    const Wrapped = Object.assign(() => null, Avatar);
    expect(isOurAvatar(Wrapped)).toBe(false);
  });

  it('is not on a plain element type', () => {
    expect(isOurAvatar('img')).toBe(false);
  });
});
