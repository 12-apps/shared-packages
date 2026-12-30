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

import { DIALOG_COLUMN, placeByWidth, type DialogPlacementOptions } from '../../../../dialog-placement';
import { Dialog, DialogActions, DialogContent } from '../index';

afterEach(cleanup);

const COLUMNS = { media: 340, wideMedia: 440, content: 420 };

function draw(ui: ReactElement) {
  return render(<ThemeProvider theme={createTheme()}>{ui}</ThemeProvider>);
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
  it('is a grid of the two columns from 900px, in rem, and the paper does not scroll', () => {
    draw(dialog({ columns: COLUMNS }));
    expect(at(paper(), 900, 'display', 'grid-template-columns', 'grid-template-rows', 'overflow', 'width')).toEqual([
      'grid',
      '21.25rem 26.25rem',
      'minmax(0, 1fr) auto auto',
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
    expect(area('content')).toEqual(['2', '1/-1']);
    expect(at(actions(), 900, 'grid-column', 'grid-row')).toEqual(['1', '3']);
    expect(area('message')).toEqual(['1', '']);
    expect(area('inner')).toEqual(['1/-1', '1/-1']);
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
    expect(at(actions(), 900, 'grid-column', 'grid-row')).toEqual(['1', '3']);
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
