/**
 * THE HOURS OVER A BREAK READ AT THE CONTRAST THE THEME DECLARES, ON THE WEB (FUT-8238).
 *
 * Where a block's ink does not read on the hatch, the hatch keeps to the block's padding and the words lie on the
 * block's own fill. What is measured is what each part of the band is painted with.
 */
import { createTheme, type CSSObject, type Theme } from '@mui/material/styles/index.js';
import { describe, expect, it } from 'vitest';

import { muiThemeOptionsFrom } from '../../../../provider/mui-bridge';
import { inkOn, worstRatio } from '../../../../tokens/hold-contrast';
import { markOnPage, readsOnHatch } from '../../../../tokens/mark-on-page';
import { rem } from '../../../../tokens/relative';
import type { UiTheme } from '../../../../tokens/theme';
import { SCHEDULE_GRID_METRICS as M } from '../ScheduleGrid.metrics';
import { breakSx } from '../ScheduleGrid.styles';
import type { ScheduleBlockTone } from '../ScheduleGrid.types';
import { blockGround, blockToneStyles, breakHatch, cellGround } from '../schedule-tones';
import { BODY_TONES, CASES, DEFAULT, heavyCellTheme, SIGNAL_TONES, solvedThemes, SPAN, themesOf, TONES, TYPED_WARNINGS, typedTheme } from './break-under-words.fixture';

const webOf = (theme: UiTheme): Theme => createTheme(muiThemeOptionsFrom(theme));
const bandOf = (theme: Theme, tone: ScheduleBlockTone): CSSObject => (breakSx(SPAN, tone) as (theme: Theme) => CSSObject)(theme);
const hatchOf = (theme: Theme): string => breakHatch(theme, rem(theme, M.breakStripe.ink), rem(theme, M.breakStripe.ink + M.breakStripe.gap), markOnPage(theme));
const inkOf = (theme: Theme, tone: ScheduleBlockTone): string => String(blockToneStyles(theme, tone).color);
/** The stripe and the gap of a hatch, as painted. */
const hatchGrounds = (theme: Theme): string[] => [inkOn(markOnPage(theme), theme.palette.background.default), theme.palette.background.default];
/** A block's own fill, as painted over its cell. */
const ownFill = (theme: Theme, tone: ScheduleBlockTone): string => {
  const fill = String(blockToneStyles(theme, tone).backgroundColor);
  return fill === 'transparent' ? cellGround(theme) : inkOn(fill, cellGround(theme));
};
/** What the words lie on in a band: its hatch, or the block's fill where the band paints nothing there. */
const underWords = (theme: Theme, tone: ScheduleBlockTone): string[] => (bandOf(theme, tone).background ? hatchGrounds(theme) : [ownFill(theme, tone)]);

describe.each(CASES)('a break under the words, $name', ({ mode, contrast }) => {
  it('leaves the hours of every tone at the declared text, in every solved theme', () => {
    for (const theme of solvedThemes(mode, contrast).map(webOf)) {
      for (const tone of TONES) expect(worstRatio(inkOf(theme, tone), underWords(theme, tone), 1), tone).toBeGreaterThanOrEqual(contrast.text);
    }
  });

  it('in no theme reads under the declared text and lower than on the better of the hatch and the fill', () => {
    for (const theme of themesOf(mode, contrast).map(webOf)) {
      for (const tone of TONES) {
        const [now, whole, own] = [underWords(theme, tone), hatchGrounds(theme), [ownFill(theme, tone)]].map((grounds) => worstRatio(inkOf(theme, tone), grounds, 1));
        expect(now, `${tone} on ${theme.palette.warning.main}`).toBeGreaterThanOrEqual(Math.min(contrast.text, Math.max(whole!, own!)));
      }
    }
  });

  it('shows the break in stripes at the declared non-text, across the band or in both of its paddings', () => {
    for (const theme of solvedThemes(mode, contrast).map(webOf)) {
      const [stripe, page] = hatchGrounds(theme);
      expect(worstRatio(stripe!, [page!], 1)).toBeGreaterThanOrEqual(contrast.nonText);
      for (const tone of TONES) {
        const band = bandOf(theme, tone);
        expect(band).toMatchObject({ position: 'absolute', top: 0, bottom: 0, left: '25%', width: '25%', pointerEvents: 'none' });
        if (band.background) {
          expect(band.background).toBe(hatchOf(theme));
          expect(band).not.toHaveProperty('&::before');
          continue;
        }
        const strip = { content: '""', position: 'absolute', left: 0, right: 0, height: rem(theme, M.blockPadding.y), background: hatchOf(theme) };
        expect(band['&::before']).toEqual({ ...strip, top: 0 });
        expect(band['&::after']).toEqual({ ...strip, bottom: 0 });
      }
    }
  });
});

describe.each(['light', 'dark'] as const)('at the default contrast, %s', (mode) => {
  it('keeps the whole hatch under the body ink', () => {
    for (const theme of themesOf(mode, DEFAULT).map(webOf)) for (const tone of BODY_TONES) expect(bandOf(theme, tone).background, tone).toBe(hatchOf(theme));
  });

  it('keeps the hatch out of the words of a tone whose ink is calculated for its own fill', () => {
    for (const theme of solvedThemes(mode, DEFAULT).map(webOf)) for (const tone of SIGNAL_TONES) expect(bandOf(theme, tone).background, tone).toBeUndefined();
  });
});

describe.each(['light', 'dark'] as const)('a typed warning whose ink reads better on the hatch, at 7, %s', (mode) => {
  it.each(TYPED_WARNINGS[mode])('keeps the whole hatch under the hours on $main, and the typed colours', (warning) => {
    const theme = webOf(typedTheme(mode, { text: 7, nonText: 3 }, warning));
    expect(blockToneStyles(theme, 'late')).toMatchObject({ backgroundColor: warning.main, color: warning.contrastText });
    expect(bandOf(theme, 'late').background).toBe(hatchOf(theme));
    for (const tone of ['away', 'uncovered'] as const) expect(bandOf(theme, tone).background, tone).toBeUndefined();
  });
});

it('weighs the hatch against the cell where the block has no fill of its own', () => {
  const theme = webOf(heavyCellTheme());
  for (const tone of ['away', 'uncovered'] as const) {
    const [onHatch, onCell] = [hatchGrounds(theme), [cellGround(theme)]].map((grounds) => worstRatio(inkOf(theme, tone), grounds, 1));
    expect(onHatch).toBeLessThan(7);
    expect(onHatch).toBeGreaterThan(onCell!);
    expect(bandOf(theme, tone).background, tone).toBe(hatchOf(theme));
  }
});

describe('readsOnHatch', () => {
  const [theme] = solvedThemes('light', DEFAULT);
  const page = theme!.palette.background.default;
  /** A fill every ink here but the page's own reads on, and one the page's own does. */
  const [pale, deep] = ['#ffffff', '#000000'];

  it('asks the stripe and the gap both', () => {
    expect(readsOnHatch(theme!, theme!.palette.text.primary, pale)).toBe(true);
    expect(worstRatio(page, [markOnPage(theme!)], 1)).toBeLessThan(4.5);
    expect(readsOnHatch(theme!, page, deep)).toBe(false);
    expect(readsOnHatch({ ...theme!, contrast: { text: 1.5, nonText: 1 } }, page, deep)).toBe(false);
    expect(readsOnHatch({ ...theme!, contrast: { text: 3.5, nonText: 3 } }, markOnPage(theme!), pale)).toBe(false);
  });

  it('asks the number the theme declares', () => {
    const ink = theme!.palette.text.primary;
    const reads = worstRatio(ink, [markOnPage(theme!)], 1);
    expect(readsOnHatch({ ...theme!, contrast: { text: reads - 0.01, nonText: 3 } }, ink, pale)).toBe(true);
    expect(readsOnHatch({ ...theme!, contrast: { text: reads + 0.01, nonText: 3 } }, ink, pale)).toBe(false);
  });

  it('measures a see-through mark as it shows over the page', () => {
    const faint = { ...theme!, palette: { ...theme!.palette, action: { ...theme!.palette.action, disabled: 'rgba(0, 0, 0, 0.1)' } } };
    const ink = '#595959';
    expect(worstRatio(ink, ['#000000'], 1)).toBeLessThan(4.5);
    expect(readsOnHatch(faint, ink, pale)).toBe(true);
  });

  it('keeps the hatch where the fill reads no better, and clears it where the fill does', () => {
    const ink = markOnPage(theme!);
    const onStripe = worstRatio(ink, [ink], 1);
    expect(onStripe).toBeLessThan(4.5);
    expect(readsOnHatch(theme!, ink, ink)).toBe(true);
    expect(readsOnHatch(theme!, ink, page)).toBe(false);
  });
});

describe('blockGround', () => {
  const theme = solvedThemes('light', DEFAULT)[0]!;

  it('is an opaque fill itself, on a page nobody can read too', () => {
    expect(blockGround(theme, '#ff9800')).toBe('#ff9800');
    const unread = { ...theme, palette: { ...theme.palette, background: { ...theme.palette.background, default: 'var(--page)' } } };
    expect(blockGround(unread, '#ff9800')).toBe('#ff9800');
  });

  it('is the cell under no fill, and the fill over the cell where it is see-through', () => {
    expect(blockGround(theme, 'transparent')).toBe(cellGround(theme));
    expect(blockGround(theme, 'rgba(0, 0, 0, 0.5)')).toBe(inkOn('rgba(0, 0, 0, 0.5)', cellGround(theme)));
  });
});
