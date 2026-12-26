import { describe, expect, it } from 'vitest';

import { TAP_FLOOR_PX } from '../../../platform/tap-reach';
import { APP_FRAME_XXS } from '../../layout/AppFrame/AppFrame.metrics';
import {
  HEADER_BUTTON_MIN_TAP,
  HEADER_BUTTON_PADDING_Y_UNITS,
  HEADER_CONTROL,
  HEADER_CONTROL_XXS_MAX_WIDTH,
  headerControlAt,
} from './HeaderButton.metrics';
import * as web from './index';

describe('the header-control size token', () => {
  it('is 44 with a 22 glyph, and 40 with a 20 glyph on the narrowest phones', () => {
    expect(HEADER_CONTROL).toEqual({ size: 44, glyph: 22, xxs: { size: 40, glyph: 20 } });
  });

  it("takes its xxs box from the tap floor and its xxs width from the shell's", () => {
    expect(HEADER_CONTROL.xxs.size).toBe(TAP_FLOOR_PX);
    expect(HEADER_CONTROL_XXS_MAX_WIDTH).toBe(APP_FRAME_XXS.maxWidth);
    expect(HEADER_CONTROL_XXS_MAX_WIDTH).toBe(374);
  });

  it.each([
    [320, { size: 40, glyph: 20 }],
    [374, { size: 40, glyph: 20 }],
    [375, { size: 44, glyph: 22 }],
    [390, { size: 44, glyph: 22 }],
    [1280, { size: 44, glyph: 22 }],
  ])('draws the right rung at %i px', (width, rung) => {
    expect(headerControlAt(width)).toEqual(rung);
  });

  it('is exported from the web entry (the native one: HeaderButton.native.test.tsx)', () => {
    expect(web.HEADER_CONTROL).toBe(HEADER_CONTROL);
    expect(web.headerControlAt).toBe(headerControlAt);
    expect(web.HEADER_CONTROL_XXS_MAX_WIDTH).toBe(HEADER_CONTROL_XXS_MAX_WIDTH);
  });

  it("sets the web button's padding around one 16px line (28px) to fill the 44", () => {
    expect(HEADER_BUTTON_PADDING_Y_UNITS).toBe(1);
  });

  it("is the native button's floor on every width: the xxs size", () => {
    expect(HEADER_BUTTON_MIN_TAP).toBe(HEADER_CONTROL.xxs.size);
  });
});
