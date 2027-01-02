import { describe, expect, it } from 'vitest';

import { inkOnStops } from '../brand-fill';
import { movedFillLine } from '../control-ink';
import { worstRatio } from '../hold-contrast';
import { createUiTheme, type UiTheme } from '../theme';

/** What the Button asks of a fill that left its colour, and of an ink over stops that do not move, each on its own (FUT-8231). */

const WHITE = '#ffffff';
/** Seen on white at 3.19, and under 3 on any tint of a dark colour. */
const FILL = '#909090';
const STOOD = '#333333';
const ROLES = ['success', 'warning', 'error', 'danger', 'info'] as const;

/** A white page on which `tints` are the only soft grounds there are. */
const pageWith = (tints: Partial<Record<(typeof ROLES)[number], { main: string }>>, more: object = {}): UiTheme => {
  const theme = createUiTheme({ contrast: { text: 7 } });
  const none = Object.fromEntries(ROLES.map((role) => [role, undefined]));
  return {
    ...theme,
    uiSurfaces: { raised: WHITE, sunken: WHITE },
    ...more,
    palette: { ...theme.palette, ...none, ...tints, background: { ...theme.palette.background, default: WHITE, paper: WHITE } },
  } as UiTheme;
};

describe('the line of a fill that left the colour it stood in', () => {
  it('is none where the fill is seen on the whole page', () => {
    expect(movedFillLine(pageWith({}), STOOD, FILL)).toBeUndefined();
  });

  it.each(ROLES)('is drawn where the soft tint of %s alone hides the fill', (role) => {
    expect(movedFillLine(pageWith({ [role]: { main: '#000000' } }), STOOD, FILL)).toBe(STOOD);
  });

  it('is drawn where the soft ground a host states hides the fill', () => {
    expect(movedFillLine(pageWith({}, { uiSoftSignal: { success: '#cccccc' } }), STOOD, FILL)).toBe(STOOD);
  });

  it('is seen on that tint too, not on the page alone', () => {
    const line = movedFillLine(pageWith({}, { uiSoftSignal: { success: '#cccccc' } }), '#8c8c8c', FILL);
    expect(worstRatio(String(line), [WHITE, '#cccccc'], 3)).toBeGreaterThanOrEqual(3);
  });

  it('asks no tint of the page where the ground is known', () => {
    expect(movedFillLine(pageWith({ success: { main: '#000000' } }, { heldOn: [WHITE] }), STOOD, FILL)).toBeUndefined();
  });
});

describe('the ink on stops that do not move', () => {
  it('stays where another reads better on the worst stop and lower, under the number, on the other', () => {
    expect(inkOnStops(['#b8b8b8', '#636363'], WHITE, 4.5)).toBe(WHITE);
  });

  it('gives way where the other is lower only above the number', () => {
    expect(inkOnStops(['#b8b8b8', '#757575'], WHITE, 4.5)).toBe('#000');
  });
});
