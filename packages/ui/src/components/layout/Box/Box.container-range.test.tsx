import { createTheme, ThemeProvider } from '@mui/material/styles/index.js';
import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { Box } from './Box';
import { belowQuery, outsideQuery } from './box-below-query';
import { Stack } from '../Stack/Stack';

/** `below` going up (`from`), between two widths, in `px(N)`, and its `show` side (FUT-8509). */

const allCss = (): string => Array.from(document.querySelectorAll('style'), (style) => style.textContent ?? '').join('');
const theme = createTheme();
/** A type scale of its own: a design width grows with it, a `px(N)` one must not. */
const large = createTheme({ typography: { fontSize: 18, htmlFontSize: 20 } });

/** Compiled, never rendered: `pnpm check-types` fails when a marked line starts to compile. */
export function typed(): React.ReactElement {
  return (
    <>
      <Box below={{ from: 'px(960)', width: 'px(1200)', columns: 4 }} />
      {/* @ts-expect-error an entry names a line: `width`, `from` or `phoneOrTouch` */}
      <Box below={{ columns: 4 }} />
      {/* @ts-expect-error `show` is a container's: a phone has no other side here */}
      <Box below={{ phoneOrTouch: true, show: true }} />
      {/* @ts-expect-error a width is a number or `px(N)` */}
      <Box below={{ from: '60rem', columns: 4 }} />
    </>
  );
}

describe('belowQuery', () => {
  it('writes the upper line, the lower one, or both, of the container it names', () => {
    expect(belowQuery(theme, { width: 900 })).toBe('@container (width < 56.25rem)');
    expect(belowQuery(theme, { from: 560, container: 'staff' })).toBe('@container box-staff (width >= 35rem)');
    expect(belowQuery(theme, { from: 'px(960)', width: 'px(1200)', container: 'staff' })).toBe('@container box-staff (width >= 960px) and (width < 1200px)');
  });

  it('keeps px(N) off the type scale, where a design width follows it', () => {
    expect(belowQuery(large, { width: 'px(360)' })).toBe('@container (width < 360px)');
    expect(belowQuery(large, { width: 360 })).not.toBe(belowQuery(theme, { width: 360 }));
  });

  it('negates the whole range on the outside', () => {
    expect(outsideQuery(theme, { width: 'px(360)', container: 'a' })).toBe('@container box-a not (width < 360px)');
    expect(outsideQuery(theme, { from: 'px(360)' })).toBe('@container not (width >= 360px)');
    expect(outsideQuery(theme, { from: 'px(1)', width: 'px(2)' })).toBe('@container not ((width >= 1px) and (width < 2px))');
  });
});

describe('Box below, going up (web)', () => {
  it('gives a grid its columns per step of two containers, in the order given', () => {
    render(
      <ThemeProvider theme={large}>
        <Box
          columns={1}
          below={[
            { container: 'list', from: 'px(560)', columns: 3 },
            { container: 'wide', from: 'px(960)', width: 'px(1200)', columns: 4 },
            { container: 'wide', from: 'px(1440)', columns: 6 },
          ]}
        />
      </ThemeProvider>,
    );
    const css = allCss();
    const three = css.search(/@container box-list \(width >= 560px\)\{\.[\w-]+\{grid-template-columns:(minmax\(0, 1fr\) ?){3};\}\}/u);
    const four = css.search(/@container box-wide \(width >= 960px\) and \(width < 1200px\)\{\.[\w-]+\{grid-template-columns:(minmax\(0, 1fr\) ?){4};\}\}/u);
    const six = css.search(/@container box-wide \(width >= 1440px\)\{\.[\w-]+\{grid-template-columns:(minmax\(0, 1fr\) ?){6};\}\}/u);
    expect(three).toBeGreaterThan(-1);
    expect(four).toBeGreaterThan(three);
    expect(six).toBeGreaterThan(four);
  });

  it('hides from a line up, on Stack too', () => {
    render(<Stack below={{ container: 'up', from: 'px(561)', hidden: true }} />);
    expect(allCss()).toMatch(/@container box-up \(width >= 561px\)\{\.[\w-]+\{display:none;\}\}/u);
  });
});

describe('Box below columns on a box that is no grid (web)', () => {
  it('makes a flex row a grid while the entry holds, so each child takes the whole row', () => {
    render(<Box direction="row" wrap below={{ container: 'fold', width: 'px(240)', columns: 1 }} />);
    expect(allCss()).toMatch(/@container box-fold \(width < 240px\)\{\.[\w-]+\{display:grid;[^}]*align-content:start;grid-template-columns:minmax\(0, 1fr\);\}\}/u);
  });

  it('makes a flex column a grid for an entry with rows and no columns', () => {
    render(<Box direction="column" below={{ container: 'rows', width: 'px(240)', rows: ['auto', 1] }} />);
    expect(allCss()).toMatch(/@container box-rows \(width < 240px\)\{\.[\w-]+\{display:grid;[^}]*align-content:start;grid-template-rows:auto [^;}]+;\}\}/u);
  });

  it('stays hidden where another entry hides it', () => {
    render(<Box direction="row" below={[{ container: 'gone', width: 'px(300)', hidden: true }, { container: 'gone', width: 'px(240)', columns: 1 }]} />);
    const css = allCss();
    expect(css.lastIndexOf('@container box-gone (width < 300px)')).toBeGreaterThan(css.lastIndexOf('@container box-gone (width < 240px)'));
  });

  it('writes no display on a box that is a grid already', () => {
    render(<Box columns={2} below={{ container: 'grid', width: 'px(240)', columns: 1 }} />);
    expect(allCss()).toMatch(/@container box-grid \(width < 240px\)\{\.[\w-]+\{grid-template-columns:minmax\(0, 1fr\);\}\}/u);
  });
});

describe('Box below minTapSize (web)', () => {
  it('holds every button and link inside to the floor while the entry holds, a number in design px and a px(N) as that very px', () => {
    render(
      <>
        <Box below={{ container: 'slot', width: 'px(600)', minTapSize: 'px(40)' }} />
        <Box below={{ container: 'design', width: 'px(600)', minTapSize: 40 }} />
      </>,
    );
    const controls = String.raw`\.[\w-]+ button,\s*\.[\w-]+ a,\s*\.[\w-]+ \[role="button"\]`;
    const floor = (name: string, least: string) =>
      new RegExp(String.raw`@container box-${name} \(width < 600px\)\{${controls}\{min-height:${least};min-width:${least};\}\}`, 'u');
    expect(allCss()).toMatch(floor('slot', '40px'));
    expect(allCss()).toMatch(floor('design', String.raw`2\.5rem`));
  });
});

describe('Box below show (web)', () => {
  it('leaves outside the entry and keeps the display it has inside', () => {
    render(<Box component="span" direction="row" below={{ container: 'body', width: 'px(361)', show: true }} dataTestId="narrow" />);
    expect(allCss()).toMatch(/@container box-body not \(width < 361px\)\{\.[\w-]+\{display:none;\}\}/u);
    expect(screen.getByTestId('narrow')).toHaveStyle({ display: 'flex' });
  });

  it('is drawn where any of its entries holds: outside every one is one query in the next', () => {
    render(<Box below={[{ container: 'a', width: 'px(201)', show: true }, { container: 'b', from: 'px(901)', show: true }]} />);
    expect(allCss()).toMatch(/@container box-a not \(width < 201px\)\{@container box-b not \(width >= 901px\)\{\.[\w-]+\{display:none;\}\}\}/u);
  });

  it('writes no outside query without it', () => {
    const before = allCss().split(' not (').length;
    render(<Box below={{ container: 'none', width: 'px(777)', wrap: true }} />);
    expect(allCss()).toContain('(width < 777px)');
    expect(allCss().split(' not (')).toHaveLength(before);
  });
});
