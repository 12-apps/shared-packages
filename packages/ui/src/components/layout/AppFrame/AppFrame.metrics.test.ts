import { describe, expect, it } from 'vitest';

import { appFrameEndBleed, appFrameEndBleedUnder } from './AppFrame.metrics';

describe('the end-side bleeds', () => {
  it('appFrameEndBleed stops where the end room starts', () => {
    expect(appFrameEndBleed('16px')).toEqual({
      mr: 'calc(-1 * max(0px, 16px - var(--app-frame-end-room, 0px)))',
      pr: 'max(0px, 16px - var(--app-frame-end-room, 0px))',
    });
  });

  it("appFrameEndBleedUnder runs to Main's edge under the room, and pads that much back", () => {
    expect(appFrameEndBleedUnder('24px')).toEqual({
      mr: 'calc(-1 * max(24px, var(--app-frame-end-room, 0px)))',
      pr: 'max(24px, var(--app-frame-end-room, 0px))',
    });
  });
});
