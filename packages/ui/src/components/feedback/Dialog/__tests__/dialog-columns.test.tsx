/**
 * `placeByWidth({ columns, footerHidden })`: two columns and the footer from
 * 900px, a footer that folds under it (FUT-9458).
 *
 * jsdom has no layout, so each rule emotion wrote is matched against the real
 * DOM to say what an element is given at a width.
 */
import { createTheme, ThemeProvider } from '@mui/material/styles/index.js';
import { cleanup, render, screen } from '@testing-library/react';
import type { ReactElement } from 'react';
import { afterEach, describe, expect, it } from 'vitest';

import { DIALOG_COLUMN, placeByWidth, type DialogPlacement, type DialogPlacementOptions } from '../../../../dialog-placement';
import { Dialog, DialogActions, DialogContent } from '../index';

afterEach(cleanup);

const COLUMNS = { media: 340, wideMedia: 440, content: 420 };

function draw(ui: ReactElement, theme = createTheme()) {
  return render(<ThemeProvider theme={theme}>{ui}</ThemeProvider>);
}

const WrappedFooter = () => (
  <DialogActions>
    <button type="button">buy</button>
  </DialogActions>
);

const dialog = (options: DialogPlacementOptions, footer: ReactElement = <DialogActions>pay</DialogActions>) => (
  <Dialog open showCloseButton={false} dataTestId="d" placement={placeByWidth(options)}>
    <div {...DIALOG_COLUMN.close} data-testid="close">x</div>
    <div {...DIALOG_COLUMN.media} data-testid="media">photo</div>
    <div {...DIALOG_COLUMN.content} data-testid="content">choices</div>
    <div data-testid="message">sold out</div>
    <div className="MuiModal-root" data-testid="inner">question</div>
    {footer}
  </Dialog>
);

function holds(query: string, width: number): boolean {
  const bound = (side: 'min' | 'max') => new RegExp(`${side}-width: ?([\\d.]+)px`).exec(query)?.[1];
  return width >= Number(bound('min') ?? 0) && width <= Number(bound('max') ?? Infinity);
}

function rulesAt(width: number): CSSStyleRule[] {
  const all = Array.from(document.querySelectorAll('style'), (tag) => Array.from(tag.sheet?.cssRules ?? [])).flat();
  const plain = all.filter((rule): rule is CSSStyleRule => rule instanceof CSSStyleRule);
  const queried = all
    .filter((rule): rule is CSSMediaRule => rule instanceof CSSMediaRule && holds(rule.media.mediaText, width))
    .flatMap((rule) => Array.from(rule.cssRules) as CSSStyleRule[]);
  return [...plain, ...queried];
}

const weight = (selector: string) => (selector.match(/[.[]/g) ?? []).length;

/** The value an element is given at this width, the more specific selector over the less. */
function given(element: Element, property: string, width: number): string {
  const matching = rulesAt(width).flatMap((rule) =>
    rule.selectorText
      .split(/,(?![^(]*\))/)
      .filter((selector) => rule.style.getPropertyValue(property) && element.matches(selector))
      .map((selector) => ({ value: rule.style.getPropertyValue(property), weight: weight(selector) })),
  );
  // A stable sort: of two rules as specific, the later one is last.
  return matching.sort((a, b) => a.weight - b.weight).at(-1)?.value ?? '';
}

const paper = () => document.querySelector<HTMLElement>('.MuiDialog-paper')!;
const actions = () => document.querySelector<HTMLElement>('.MuiDialogActions-root')!;
const at = (element: Element, width: number, ...properties: string[]) => properties.map((p) => given(element, p, width));
const area = (id: string, width = 1280) => at(screen.getByTestId(id), width, 'grid-column', 'grid-row');

describe('Dialog columns (web)', () => {
  it('refuses, as a type, a function of the caller around the placement', () => {
    const placed = placeByWidth({ columns: COLUMNS });
    // @ts-expect-error the wrapper carries neither of the marks `Dialog` reads.
    const wrapped: DialogPlacement = (theme, look) => placed(theme, look);
    expect(wrapped).not.toHaveProperty('hasColumns');
  });

  it('is a grid of the two columns from 900px, in rem, and the paper does not scroll', () => {
    draw(dialog({ columns: COLUMNS }));
    expect(at(paper(), 900, 'display', 'grid-template-columns', 'grid-template-rows', 'overflow', 'width')).toEqual([
      'grid',
      '21.25rem 26.25rem',
      'minmax(0, 1fr)',
      'hidden',
      'auto',
    ]);
  });

  it('holds the paper still with no footer or content slot in it', () => {
    draw(
      <Dialog open showCloseButton={false} placement={placeByWidth({ columns: COLUMNS })}>
        <div {...DIALOG_COLUMN.content}>choices</div>
      </Dialog>,
    );
    expect(given(paper(), 'overflow', 900)).toBe('hidden');
  });

  it('puts the media column over the footer and the content column beside both', () => {
    draw(dialog({ columns: COLUMNS }));
    expect(area('media')).toEqual(['1', '1']);
    expect(area('content')).toEqual(['2', '1/span 100']);
    expect(at(actions(), 900, 'grid-column', 'grid-row')).toEqual(['1', '100']);
    expect(area('message')).toEqual(['1', '']);
    expect(area('inner')).toEqual(['1/-1', '1/span 100']);
    expect([given(screen.getByTestId('media'), 'min-height', 900), given(screen.getByTestId('content'), 'min-height', 900)]).toEqual(['0', '0']);
  });

  it('lays the close button over the top end corner of the content column', () => {
    draw(dialog({ columns: COLUMNS }));
    expect(area('close')).toEqual(['2', '1']);
    expect(at(screen.getByTestId('close'), 900, 'position', 'top', 'right', 'z-index')).toEqual([
      'absolute',
      '0.75rem',
      '0.75rem',
      '6',
    ]);
  });

  it.each([
    [1535, '21.25rem 26.25rem'],
    [1536, '27.5rem 26.25rem'],
  ])('at %ipx has the columns %s', (width, columns) => {
    draw(dialog({ columns: COLUMNS }));
    expect(given(paper(), 'grid-template-columns', width)).toBe(columns);
  });

  it('keeps the media width past 1536px with no wide one, and takes any CSS length', () => {
    draw(dialog({ columns: { media: '30vw', content: '20em' } }));
    expect(given(paper(), 'grid-template-columns', 1920)).toBe('30vw 20em');
  });

  const Columns = () => (
    <>
      <div {...DIALOG_COLUMN.media} data-testid="media">photo</div>
      <div {...DIALOG_COLUMN.content} data-testid="content">choices</div>
    </>
  );

  it.each([
    ['no footer', null],
    ['a footer a component renders', <WrappedFooter key="f" />],
    ['a component that renders the columns', <Columns key="c" />],
  ])('places the named columns in the paper itself with %s', (name, extra) => {
    draw(
      <Dialog open showCloseButton={false} placement={placeByWidth({ columns: COLUMNS })}>
        {name === 'a component that renders the columns' ? null : <Columns />}
        {extra}
      </Dialog>,
    );
    expect([screen.getByTestId('media').parentElement, screen.getByTestId('content').parentElement]).toEqual([paper(), paper()]);
    expect(area('content')).toEqual(['2', '1/span 100']);
  });

  it('keeps any number of unnamed children in the media column, the footer after them', () => {
    draw(
      <Dialog open showCloseButton={false} placement={placeByWidth({ columns: COLUMNS })}>
        <div {...DIALOG_COLUMN.media}>photo</div>
        <div data-testid="one">sold out</div>
        <div data-testid="two">last one</div>
        <div {...DIALOG_COLUMN.content} data-testid="content">choices</div>
        <DialogActions>pay</DialogActions>
      </Dialog>,
    );
    // One row the caller's children can reach: the rest are the grid's own, so none falls past the footer's.
    expect(given(paper(), 'grid-template-rows', 900)).toBe('minmax(0, 1fr)');
    expect([area('one'), area('two')]).toEqual([['1', ''], ['1', '']]);
    expect([given(actions(), 'grid-row', 900), area('content')[1]]).toEqual(['100', '1/span 100']);
  });

  it.each([
    [1535, '21.25rem 26.25rem'],
    [1600, '27.5rem 26.25rem'],
  ])('at %ipx keeps the columns %s on a theme whose md is not 900', (width, columns) => {
    draw(dialog({ columns: COLUMNS }), createTheme({ breakpoints: { values: { xs: 0, sm: 600, md: 960, lg: 1200, xl: 1536 } } }));
    expect(given(paper(), 'grid-template-columns', width)).toBe(columns);
  });

  it('arranges nothing under 900px, nor without the option', () => {
    const view = draw(dialog({ columns: COLUMNS }));
    expect([given(paper(), 'display', 899), ...area('content', 899)]).toEqual(['flex', '', '']);
    view.unmount();
    draw(dialog({}));
    expect([given(paper(), 'display', 1920), ...area('content', 1920)]).toEqual(['flex', '', '']);
  });
});

describe('Dialog footerHidden (web)', () => {
  it.each([
    [389, 'none'],
    [899, 'none'],
    [900, 'flex'],
  ])('at %ipx gives the footer display "%s", still mounted', (width, display) => {
    draw(dialog({ footerHidden: true }));
    expect(given(actions(), 'display', width)).toBe(display);
    expect(actions().isConnected).toBe(true);
  });

  it('shows the footer without the option', () => {
    draw(dialog({ footerHidden: false }));
    expect(given(actions(), 'display', 390)).toBe('flex');
  });

  it('folds and places a footer that a component renders', () => {
    draw(
      <Dialog open showCloseButton={false} placement={placeByWidth({ footerHidden: true, columns: COLUMNS })}>
        <p>body</p>
        <WrappedFooter />
      </Dialog>,
    );
    expect(given(actions(), 'display', 390)).toBe('none');
    expect(at(actions(), 900, 'grid-column', 'grid-row')).toEqual(['1', '100']);
  });

  const Row = () => (
    <div>
      <DialogActions>
        <button type="button">inner</button>
      </DialogActions>
    </div>
  );

  it.each([
    ['a named column', <div key="c" {...DIALOG_COLUMN.content}><DialogActions>inner</DialogActions></div>, { columns: COLUMNS }],
    ['the caller\'s own box beside a content slot', <div key="b"><DialogActions>inner</DialogActions></div>, {}],
    ['a component\'s own box', <Row key="r" />, {}],
  ])('leaves a row nested in %s shown', (_name, nested, options) => {
    draw(
      <Dialog open showCloseButton={false} placement={placeByWidth({ footerHidden: true, ...options })}>
        <DialogContent>body</DialogContent>
        {nested}
      </Dialog>,
    );
    expect(given(actions(), 'display', 390)).toBe('flex');
  });

  it('folds a footer a component renders in a dialog with no slot of its own', () => {
    draw(
      <Dialog open showCloseButton={false} placement={placeByWidth({ footerHidden: true })}>
        <p>body</p>
        <WrappedFooter />
      </Dialog>,
    );
    expect(given(actions(), 'display', 390)).toBe('none');
  });

  it('marks no body wrapper without the option', () => {
    draw(
      <Dialog open showCloseButton={false} placement={placeByWidth({ topOffset: 40 })}>
        <p>body</p>
      </Dialog>,
    );
    expect(screen.getByText('body').parentElement).not.toHaveAttribute('data-dialog-body');
  });

  it('leaves the footer of something drawn inside the columns alone', () => {
    draw(
      <Dialog open placement={placeByWidth({ footerHidden: true })}>
        <DialogContent>
          <div>
            <DialogActions>
              <button type="button">inner</button>
            </DialogActions>
          </div>
        </DialogContent>
      </Dialog>,
    );
    expect(given(actions(), 'display', 390)).toBe('flex');
  });
});
