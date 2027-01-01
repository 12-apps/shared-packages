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
import { BODY_TONES, CASES, DEFAULT, heavyCellTheme, SIGNAL_TONES, solvedThemes, SPAN, TONES, TYPED_WARNINGS, typedTheme, unsolvedThemes } from './__tests__/break-under-words.fixture';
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
    const inBand = [...band.querySelectorAll('pattern')].map((pattern) => {
      const fills = [...pattern.querySelectorAll('rect')].map((rect) => rect.getAttribute('fill'));
      const strip = [...band.children].find((child) => child.contains(pattern)) as HTMLElement;
      const { position, top, bottom, left, right, height, overflowY } = getComputedStyle(strip);
      expect({ position, left, right, overflowY }).toEqual({ position: 'absolute', left: '0px', right: '0px', overflowY: 'hidden' });
      return { fills, strip: `top ${top || 'auto'}, bottom ${bottom || 'auto'}, height ${height || 'auto'}` };
    });
    return [tone, inBand] as const;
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

  it('in no theme nobody solved reads under the declared text and lower than on the better of the hatch and the fill', () => {
    for (const theme of unsolvedThemes(mode, contrast)) {
      const page = theme.palette.background.default;
      for (const [tone, hatches] of drawn(theme)) {
        const reads = (grounds: string[]): number => worstRatio(nativeBlockPaint(theme, tone).ink, grounds, 1);
        const [onHatch, onFill] = [reads([inkOn(markOnPage(theme), page), page]), reads([ownFill(theme, tone)])];
        const now = hatches.some(({ strip }) => strip === WHOLE) ? onHatch : onFill;
        expect(now, `${tone} on ${theme.palette.warning.main}`).toBeGreaterThanOrEqual(Math.min(contrast.text, Math.max(onHatch, onFill)));
      }
    }
  });
});

describe.each(['light', 'dark'] as const)('a typed warning whose ink reads better on the hatch, on a device at 7, %s', (mode) => {
  it.each(TYPED_WARNINGS[mode])('keeps the whole hatch under the hours on $main, and the typed colours', (warning) => {
    const theme = typedTheme(mode, { text: 7, nonText: 3 }, warning);
    expect(nativeBlockPaint(theme, 'late')).toMatchObject({ background: warning.main, ink: warning.contrastText });
    const read = drawn(theme);
    expect(read.get('late')?.map(({ strip }) => strip)).toEqual([WHOLE]);
    for (const tone of ['away', 'uncovered'] as const) expect(read.get(tone)?.map(({ strip }) => strip), tone).toEqual(STRIPS);
  });
});

it('weighs the hatch against the cell where the block has no fill of its own, on a device', () => {
  const read = drawn(heavyCellTheme());
  for (const tone of ['away', 'uncovered'] as const) expect(read.get(tone)?.map(({ strip }) => strip), tone).toEqual([WHOLE]);
});

describe.each(['light', 'dark'] as const)('on a device at the default contrast, %s', (mode) => {
  const whole = (read: ReturnType<typeof drawn>, tone: ScheduleBlockTone): void => expect(read.get(tone)?.map(({ strip }) => strip), tone).toEqual([WHOLE]);

  it('keeps the whole hatch under the body ink, in a theme nobody solved', () => {
    for (const read of unsolvedThemes(mode, DEFAULT).map(drawn)) for (const tone of BODY_TONES) whole(read, tone);
  });

  it('in a solved theme keeps it there, and out of the words of a tone whose ink is calculated for its own fill', () => {
    for (const read of solvedThemes(mode, DEFAULT).map(drawn)) {
      for (const tone of BODY_TONES) whole(read, tone);
      for (const tone of SIGNAL_TONES) expect(read.get(tone), tone).toHaveLength(2);
    }
  });
});
