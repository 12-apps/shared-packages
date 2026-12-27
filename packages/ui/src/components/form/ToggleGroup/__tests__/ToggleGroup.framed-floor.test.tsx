/** The `framed` look's floor-filter variants on the web (FUT-9158): top icons, the inverse choice, the raised frame, a regular label, content-wide parts. */
import { createTheme, ThemeProvider, type Theme } from '@mui/material/styles/index.js';
import { render, screen } from '@testing-library/react';
import React from 'react';
import { describe, expect, it } from 'vitest';

import { ToggleGroup } from '../ToggleGroup';
import type { ToggleGroupProps } from '../ToggleGroup.types';
import { contrastOf } from './framed-floor-contrast';
import { ruleStyle } from './framed-css';

const SURFACES = {
  light: { raised: '#f6f3ec', borderOnSunken: '#c9c2b4' },
  dark: { raised: '#23262b', borderOnSunken: '#4a4f57' },
} as const;

const themeOf = (mode: 'light' | 'dark'): Theme => createTheme({ palette: { mode }, uiSurfaces: SURFACES[mode] });
const light = themeOf('light');

/** A theme colour as the DOM spells it back. */
function css(colour: string): string {
  const probe = document.createElement('div');
  probe.style.color = colour;
  return probe.style.color;
}

const options = [
  { value: 'all', label: 'Todas', icon: <svg data-testid="glyph" /> },
  { value: 'busy', label: 'Ocupadas' },
  { value: 'free', label: 'Livres', disabled: true },
];

/** MUI mounts its ripple on the first press: a stand-in with its class, for the rule that hides it. */
function rippleIn(part: HTMLElement): HTMLElement {
  const ripple = document.createElement('span');
  ripple.className = 'MuiTouchRipple-root';
  return part.appendChild(ripple);
}

function draw(props: Partial<Omit<ToggleGroupProps, 'ref'>> = {}, theme: Theme = light) {
  const view = render(
    <ThemeProvider theme={theme}>
      <ToggleGroup look="framed" variant="exclusive" options={options} value="all" dataTestId="floor" {...props} />
    </ThemeProvider>,
  );
  const part = (value: string) => screen.getByTestId(`floor-item-${value}`);
  return { group: screen.getByTestId('floor'), part, unmount: view.unmount };
}

describe('ToggleGroup look="framed": iconPosition and labelWeight', () => {
  it('top puts the icon above the label', () => {
    draw({ iconPosition: 'top' });
    const row = screen.getByText('Todas').parentElement!;
    expect([getComputedStyle(row).flexDirection, getComputedStyle(row).alignItems, ruleStyle(row).gap]).toEqual(['column', 'center', '0.0625rem']);
    expect(Array.from(row.children).map((child) => child.tagName)).toEqual(['svg', 'SPAN']);
  });

  it('a long label under a top icon still ends in an ellipsis', () => {
    draw({ iconPosition: 'top' });
    const label = getComputedStyle(screen.getByText('Todas'));
    expect([label.maxWidth, label.minWidth, label.overflow, label.textOverflow]).toEqual(['100%', '0', 'hidden', 'ellipsis']);
    const row = getComputedStyle(screen.getByText('Todas').parentElement!);
    expect([row.maxWidth, row.overflow]).toEqual(['100%', 'hidden']);
  });

  it('regular draws 400', () => {
    expect(getComputedStyle(draw({ labelWeight: 'regular' }).part('busy')).fontWeight).toBe('400');
  });
});

describe('ToggleGroup look="framed": selection="inverse"', () => {
  it('inverse paints text.primary under background.default ink', () => {
    for (const mode of ['light', 'dark'] as const) {
      const theme = themeOf(mode);
      const shown = draw({ selection: 'inverse' }, theme);
      const style = getComputedStyle(shown.part('all'));
      expect([style.backgroundColor, style.color]).toEqual([css(theme.palette.text.primary), css(theme.palette.background.default)]);
      shown.unmount();
    }
  });

  it('inverse holds under hover', () => {
    const all = draw({ selection: 'inverse', gradient: true }).part('all');
    const hover = ruleStyle(all, ':hover');
    expect([css(hover['background-color']!), css(hover.color!)]).toEqual([css(light.palette.text.primary), css(light.palette.background.default)]);
    expect(ruleStyle(all).background ?? '').not.toContain('gradient');
  });

  it('inverse outlines a focused part in text.primary at the 2px offset', () => {
    const { part } = draw({ selection: 'inverse' });
    for (const value of ['all', 'busy']) {
      part(value).classList.add('Mui-focusVisible');
      const style = getComputedStyle(part(value));
      expect([style.outline, style.outlineOffset]).toEqual([`0.125rem solid ${light.palette.text.primary}`, '0.125rem']);
    }
    const chosen = getComputedStyle(part('all'));
    expect([chosen.backgroundColor, chosen.color]).toEqual([css(light.palette.text.primary), css(light.palette.background.default)]);
  });

  it('inverse hides the focus ripple', () => {
    const { part } = draw({ selection: 'inverse' });
    const ripple = rippleIn(part('busy'));
    expect(getComputedStyle(ripple).display).not.toBe('none');
    part('busy').classList.add('Mui-focusVisible');
    expect(getComputedStyle(ripple).display).toBe('none');
  });

  it('fill and quiet keep their outline', () => {
    for (const [selection, colour] of [['fill', light.palette.primary.main], ['quiet', light.palette.text.primary]] as const) {
      const shown = draw({ selection });
      shown.part('busy').classList.add('Mui-focusVisible');
      const style = getComputedStyle(shown.part('busy'));
      expect([style.outline, style.outlineOffset]).toEqual([`0.125rem solid ${colour}`, '0.125rem']);
      expect(getComputedStyle(rippleIn(shown.part('busy'))).display).not.toBe('none');
      shown.unmount();
    }
  });

  it('a disabled chosen part still greys under inverse', () => {
    const all = draw({ selection: 'inverse', disabled: true }).part('all');
    const style = getComputedStyle(all);
    expect([style.backgroundColor, style.color]).toEqual([css(light.palette.action.disabledBackground), css(light.palette.text.primary)]);
  });

  it('draws inverse as fill under another look', () => {
    const all = draw({ selection: 'inverse', look: 'grouped' }).part('all');
    expect(getComputedStyle(all).backgroundColor).toBe(css(light.palette.primary.main));
  });
});

describe('ToggleGroup look="framed": frame="raised" and partMinWidth="content"', () => {
  it('raised frame reads the host\'s raised and borderOnSunken', () => {
    for (const mode of ['light', 'dark'] as const) {
      const shown = draw({ frame: 'raised' }, themeOf(mode));
      const style = getComputedStyle(shown.group);
      expect([style.backgroundColor, style.borderTopColor, style.borderTopWidth, style.borderTopStyle]).toEqual([
        css(SURFACES[mode].raised), css(SURFACES[mode].borderOnSunken), '1px', 'solid',
      ]);
      shown.unmount();
    }
  });

  it('unchosen parts take the frame\'s ground', () => {
    const busy = draw({ frame: 'raised' }).part('busy');
    expect([getComputedStyle(busy).backgroundColor, getComputedStyle(busy).color]).toEqual([css(SURFACES.light.raised), css(light.palette.text.primary)]);
    const hover = ruleStyle(busy, ':hover');
    expect([css(hover['background-color']!), css(hover.color!)]).toEqual([css(light.palette.action.hover), css(light.palette.text.primary)]);
  });

  it('content parts never shrink under their label', () => {
    expect(ruleStyle(draw({ partMinWidth: 'content' }).group)['grid-auto-columns']).toBe('minmax(max-content, 1fr)');
  });

  it('frame is at least its content wide', () => {
    const { group } = draw({ partMinWidth: 'content' });
    expect([ruleStyle(group)['min-width'], ruleStyle(group).width, ruleStyle(group).display]).toEqual(['fit-content', '100%', 'grid']);
  });

  it('keeps a number for the other looks and ignores content there', () => {
    const shown = draw({ look: 'segmented', partMinWidth: 120 });
    expect(getComputedStyle(shown.part('busy')).minWidth).toBe('7.5rem');
    shown.unmount();
    expect(getComputedStyle(draw({ look: 'segmented', partMinWidth: 'content' }).part('busy')).minWidth).toBe('0');
  });
});

describe('ToggleGroup: the other looks ignore the framed values', () => {
  type Props = Partial<Omit<ToggleGroupProps, 'ref'>>;

  /** What one drawing resolves to, read and unmounted, to compare two drawings. */
  const read = (props: Props, pick: (canvas: ReturnType<typeof draw>) => string[]): string[] => {
    const drawn = draw(props);
    const found = pick(drawn);
    drawn.unmount();
    return found;
  };

  /** The row holding the first option's icon and label: its direction and its gap. */
  const rowOf = (): string[] => {
    const row = screen.getByTestId('glyph').parentElement!;
    return [getComputedStyle(row).flexDirection, ruleStyle(row).gap ?? '', getComputedStyle(row).display];
  };

  for (const look of ['grouped', 'segmented', 'fit'] as const) {
    it(`${look} keeps the label row a row under top`, () => {
      const own = read({ look }, rowOf);
      expect(own[2]).toBe('flex');
      expect(own[0]).not.toBe('column');
      expect(read({ look, iconPosition: 'top' }, rowOf)).toEqual(own);
    });

    it(`${look} keeps its frame and its unchosen ground under raised`, () => {
      const grounds = (sheet: ReturnType<typeof draw>): string[] => {
        const frame = getComputedStyle(sheet.group);
        const busy = getComputedStyle(sheet.part('busy'));
        const hover = ruleStyle(sheet.part('busy'), ':hover');
        return [frame.backgroundColor, frame.borderTopColor, busy.backgroundColor, busy.color, hover['background-color'] ?? '', hover.color ?? ''];
      };
      const raised = read({ look, frame: 'raised' }, grounds);
      expect(raised).toEqual(read({ look }, grounds));
      expect(raised).not.toContain(css(SURFACES.light.raised));
      expect(raised).not.toContain(css(SURFACES.light.borderOnSunken));
    });
  }

  it('grouped draws regular as 400 and the segmented looks keep 500', () => {
    const weight = (sample: ReturnType<typeof draw>): string[] => [getComputedStyle(sample.part('busy')).fontWeight];
    expect(read({ look: 'grouped', labelWeight: 'regular' }, weight)).toEqual(['400']);
    expect(read({ look: 'segmented', labelWeight: 'regular' }, weight)).toEqual(['500']);
    expect(read({ look: 'fit', labelWeight: 'regular' }, weight)).toEqual(['500']);
  });
});

describe('ToggleGroup look="framed": what the new props leave alone', () => {
  it('no new prop reaches a DOM attribute', () => {
    const { group, part } = draw({ iconPosition: 'top', selection: 'inverse', frame: 'raised', labelWeight: 'regular', partMinWidth: 'content' });
    for (const element of [group, part('all')]) {
      const names = element.getAttributeNames().map((name) => name.toLowerCase());
      for (const name of ['iconposition', 'selection', 'frame', 'labelweight', 'partminwidth']) expect(names).not.toContain(name);
    }
    expect(group).not.toHaveAttribute('data-selection');
  });

  it('each new prop unset keeps today\'s framed style', () => {
    const classes = (props: Partial<Omit<ToggleGroupProps, 'ref'>>) => {
      const shown = draw(props);
      const row = screen.getByText('Todas').parentElement!;
      const found = [shown.group, shown.part('all'), shown.part('busy'), row, screen.getByText('Todas')].map((element) => element.className);
      shown.unmount();
      return found;
    };
    const today = classes({});
    expect(classes({ iconPosition: 'left', frame: 'paper', selection: 'fill', labelWeight: 'medium', partMinWidth: undefined })).toEqual(today);
    // `framed` keeps ignoring a number.
    expect(classes({ partMinWidth: 120 })).toEqual(today);
    const { group, part } = draw();
    const frame = getComputedStyle(group);
    expect([frame.backgroundColor, frame.borderTopColor, frame.gridAutoColumns, frame.minWidth]).toEqual([
      css(light.palette.background.paper), css(light.palette.divider), 'minmax(0, 1fr)', '',
    ]);
    const row = screen.getByText('Todas').parentElement!;
    expect([getComputedStyle(row).flexDirection, ruleStyle(row).gap, getComputedStyle(screen.getByText('Todas')).maxWidth]).toEqual(['', '8px', '']);
    expect([getComputedStyle(part('all')).backgroundColor, getComputedStyle(part('busy')).fontWeight]).toEqual([css(light.palette.primary.main), '500']);
  });
});

describe('ToggleGroup look="framed": the inverse choice reads, by day and by night', () => {
  for (const mode of ['light', 'dark'] as const) {
    for (const frame of ['paper', 'raised'] as const) {
      it(`labels clear 4.5:1 and the focus outline 3:1 on the ${frame} frame (${mode})`, () => {
        const { group, part } = draw({ selection: 'inverse', frame }, themeOf(mode));
        const ground = getComputedStyle(group).backgroundColor;
        const chosen = getComputedStyle(part('all'));
        const unchosen = getComputedStyle(part('busy'));
        expect(unchosen.backgroundColor).toBe(ground);
        // The chosen label, and a bold count glyph in the part's own ink, on the chosen ground.
        expect(contrastOf(chosen.color, chosen.backgroundColor, ground)).toBeGreaterThanOrEqual(4.5);
        // The unchosen label, and its glyph, on the frame's ground.
        expect(contrastOf(unchosen.color, ground)).toBeGreaterThanOrEqual(4.5);
        // The outline against the frame ground it crosses, the 2px band beside a chosen part included.
        part('all').classList.add('Mui-focusVisible');
        const focused = getComputedStyle(part('all'));
        const ink = themeOf(mode).palette.text.primary;
        expect([focused.outline, focused.outlineOffset]).toEqual([`0.125rem solid ${ink}`, '0.125rem']);
        expect(contrastOf(ink, ground)).toBeGreaterThanOrEqual(3);
      });
    }
  }
});

describe('ToggleGroup look="framed": the hovered part (FUT-7256)', () => {
  // The least step between the resting and the hovered fill, by day and by night.
  const STEP = { light: 1.08, dark: 1.2 } as const;

  for (const mode of ['light', 'dark'] as const) {
    for (const frame of ['paper', 'raised'] as const) {
      it(`an unchosen part shades under the pointer and still reads on the ${frame} frame (${mode})`, () => {
        const { group, part } = draw({ frame }, themeOf(mode));
        const ground = getComputedStyle(group).backgroundColor;
        const hover = ruleStyle(part('busy'), ':hover');
        const fill = css(hover['background-color']!);
        expect(contrastOf(fill, ground)).toBeGreaterThanOrEqual(STEP[mode]);
        expect(contrastOf(css(hover.color!), fill, ground)).toBeGreaterThanOrEqual(4.5);
      });

      it(`a tap leaves no shade on the ${frame} frame (${mode})`, () => {
        const { group, part } = draw({ frame }, themeOf(mode));
        const tapped = ruleStyle(part('busy'), ':hover', true);
        expect(css(tapped['background-color']!)).toBe(getComputedStyle(group).backgroundColor);
      });

      it(`the chosen and the disabled parts keep their fill under the pointer on the ${frame} frame (${mode})`, () => {
        for (const selection of ['fill', 'quiet', 'inverse'] as const) {
          const shown = draw({ frame, selection }, themeOf(mode));
          for (const value of ['all', 'free']) {
            const rest = ruleStyle(shown.part(value));
            const hover = ruleStyle(shown.part(value), ':hover');
            expect([hover['background-color'], hover.color]).toEqual([rest['background-color'], rest.color]);
          }
          shown.unmount();
        }
      });
    }
  }
});
