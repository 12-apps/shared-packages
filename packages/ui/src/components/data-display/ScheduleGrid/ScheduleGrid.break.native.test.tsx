/** The hours over a break read at the contrast the theme declares, on a device (FUT-8238). */
import { cleanup } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { inkOn, worstRatio } from '../../../tokens/hold-contrast';
import { markOnPage } from '../../../tokens/mark-on-page';
import type { UiTheme } from '../../../tokens/theme';
import { SCHEDULE_GRID_METRICS as M } from './ScheduleGrid.metrics';
import type { ScheduleBlockTone } from './ScheduleGrid.types';
import { nativeBlockPaint } from './block-paint.native';
import { cellGround } from './schedule-tones.base';
import { BODY_TONES, CASES, DEFAULT, SIGNAL_TONES, solvedThemes, SPAN, themesOf, TONES } from './__tests__/break-under-words.fixture';
import { at, draw } from './__tests__/native-grid.native';

afterEach(cleanup);

/** The hatches of a block of each tone: what each is drawn in, and where its clipped box lies in the band. */
const WHOLE = 'top 0px, bottom 0px, height auto';
const STRIPS = [`top 0px, bottom auto, height ${M.blockPadding.y}px`, `top auto, bottom 0px, height ${M.blockPadding.y}px`];
const drawn = (theme: UiTheme): Map<ScheduleBlockTone, { fills: (string | null)[]; strip: string }[]> => {
  draw(
    {
      groups: [{ rows: TONES.map((tone) => ({ id: tone, label: tone })) }],
      cell: (row, day) => ({ blocks: TONES.filter((tone) => tone === row && day === 0).map((tone) => ({ id: tone, label: '08:00–14:00', tone, breakSpan: SPAN })) }),
    },
    theme,
  );
  const read = TONES.map((tone) => {
    const band = at(`break-${tone}`);
    const hatches = [...band.querySelectorAll('pattern')].map((pattern) => {
      const fills = [...pattern.querySelectorAll('rect')].map((rect) => rect.getAttribute('fill'));
      const strip = [...band.children].find((child) => child.contains(pattern)) as HTMLElement;
      const { position, top, bottom, left, right, height, overflowY } = getComputedStyle(strip);
      expect({ position, left, right, overflowY }).toEqual({ position: 'absolute', left: '0px', right: '0px', overflowY: 'hidden' });
      return { fills, strip: `top ${top || 'auto'}, bottom ${bottom || 'auto'}, height ${height || 'auto'}` };
    });
    return [tone, hatches] as const;
  });
  cleanup();
  return new Map(read);
};

const ownFill = (theme: UiTheme, tone: ScheduleBlockTone): string => {
  const fill = nativeBlockPaint(theme, tone).background;
  return fill === 'transparent' ? cellGround(theme) : inkOn(fill, cellGround(theme));
};

describe.each(CASES)('a break under the words on a device, $name', ({ mode, contrast }) => {
  it('leaves the hours of every tone at the declared text, and the stripes in the band or in both of its paddings', () => {
    for (const theme of solvedThemes(mode, contrast)) {
      const page = theme.palette.background.default;
      const mark = markOnPage(theme);
      expect(worstRatio(mark, [page], 1)).toBeGreaterThanOrEqual(contrast.nonText);
      for (const [tone, hatches] of drawn(theme)) {
        for (const { fills } of hatches) expect(fills).toEqual([mark, page]);
        const whole = hatches.some(({ strip }) => strip === WHOLE);
        if (whole) expect(hatches).toHaveLength(1);
        else expect(hatches.map(({ strip }) => strip)).toEqual(STRIPS);
        expect(worstRatio(nativeBlockPaint(theme, tone).ink, whole ? [mark, page] : [ownFill(theme, tone)], 1), tone).toBeGreaterThanOrEqual(contrast.text);
      }
    }
  });
});

describe.each(['light', 'dark'] as const)('on a device at the default contrast, %s', (mode) => {
  it('keeps the whole hatch under the body ink', () => {
    for (const theme of themesOf(mode, DEFAULT)) {
      const read = drawn(theme);
      for (const tone of BODY_TONES) expect(read.get(tone)?.map(({ strip }) => strip), tone).toEqual([WHOLE]);
    }
  });

  it('keeps the hatch out of the words of a tone whose ink is calculated for its own fill', () => {
    for (const theme of solvedThemes(mode, DEFAULT)) {
      const read = drawn(theme);
      for (const tone of SIGNAL_TONES) expect(read.get(tone), tone).toHaveLength(2);
    }
  });
});
