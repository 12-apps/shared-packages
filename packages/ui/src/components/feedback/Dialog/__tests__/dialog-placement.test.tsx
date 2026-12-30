/**
 * `placement={placeByWidth()}`: the screen under 390px, a sheet at the foot to
 * 899px, the end panel from 900px, on the page's ground (FUT-9457).
 *
 * jsdom has no layout, so the rules are read from the CSS emotion wrote; the
 * landing positions are measured in a browser.
 */
import { createTheme, ThemeProvider } from '@mui/material/styles/index.js';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { ReactElement } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { placeByWidth } from '../../../../dialog-placement';
import { Dialog, DialogActions, DialogContent } from '../index';

afterEach(cleanup);

const theme = createTheme({ palette: { background: { default: '#fbf7f0', paper: '#ffffff' } } });

function draw(ui: ReactElement) {
  return render(<ThemeProvider theme={theme}>{ui}</ThemeProvider>);
}

const paper = () => document.querySelector<HTMLElement>('.MuiDialog-paper')!;

/** The CSS of the paper's own classes: its base rules, and those inside each `@media`. */
function paperRules(): { base: string; media: Record<string, string> } {
  const selectors = Array.from(paper().classList, (name) => `.${name}`);
  const rules = Array.from(document.querySelectorAll('style'), (tag) => Array.from(tag.sheet?.cssRules ?? [])).flat();
  const own = (rule: CSSRule) =>
    rule instanceof CSSStyleRule && selectors.some((s) => rule.selectorText === s) ? rule.style.cssText : '';
  const media: Record<string, string> = {};
  for (const rule of rules) {
    if (!(rule instanceof CSSMediaRule)) continue;
    const text = Array.from(rule.cssRules, own).join('');
    if (text) media[rule.media.mediaText] = (media[rule.media.mediaText] ?? '') + text;
  }
  return { base: rules.map(own).join(''), media };
}

const dialog = (props: Partial<Parameters<typeof Dialog>[0]> = {}) => (
  <Dialog open dataTestId="d" {...props}>
    <DialogContent>body</DialogContent>
    <DialogActions>actions</DialogActions>
  </Dialog>
);

const FOOT = '(min-width:390px) and (max-width:899.95px)';

/** Every rule emotion wrote, as text: jsdom's parser keeps neither `:has()` nor `env()` reliably. */
const written = () => Array.from(document.querySelectorAll('style'), (tag) => tag.textContent).join('');

const last = (css: string, property: string): string | undefined =>
  [...css.matchAll(new RegExp(`(?:^|[;{ ])${property}: ([^;]+);`, 'g'))].at(-1)?.[1];

/** What a window this wide reads: the base rules, then each `@media` whose px bounds hold it. */
function appliedAt(width: number): string {
  const { base, media } = paperRules();
  const bound = (query: string, side: 'min' | 'max') => new RegExp(`${side}-width: ?([\\d.]+)px`).exec(query)?.[1];
  const holds = (query: string) => width >= Number(bound(query, 'min') ?? 0) && width <= Number(bound(query, 'max') ?? Infinity);
  return base + Object.entries(media).filter(([query]) => holds(query)).map(([, css]) => css).join('');
}

describe('Dialog placement by width (web)', () => {
  it('is the screen below the offset under 390px, on the page ground', () => {
    draw(dialog({ placement: placeByWidth({ topOffset: 40 }) }));
    const { base } = paperRules();
    expect(last(base, 'width')).toBe('100vw');
    expect(last(base, 'height')).toBe('calc(100dvh - 2.5rem)');
    expect(last(base, 'margin-top')).toBe('auto');
    expect(last(base, 'border-radius')).toBe('0');
    expect(last(base, 'background-color')).toBe('#fbf7f0');
    expect(last(base, 'background-image')).toBe('none');
  });

  it('is a sheet of 90% at most from 390px, rounded at the top with the dialog radius', () => {
    draw(dialog({ placement: placeByWidth({ topOffset: 'var(--notice, 0px)' }), borderRadius: 'md' }));
    const foot = paperRules().media[FOOT]!;
    expect(last(foot, 'height')).toBe('auto');
    expect(foot).toContain('max-height: min(90dvh, calc(100dvh - var(--notice, 0px)))');
    expect(last(foot, 'border-radius')).toBe('8px 8px 0 0');
  });

  it('is the full-height end panel from 900px, at the width given', () => {
    draw(dialog({ placement: placeByWidth({ topOffset: 40, endWidth: 420 }) }));
    const end = paperRules().media['(min-width:900px)']!;
    expect(last(end, 'width')).toBe('26.25rem');
    expect(last(end, 'height')).toBe('calc(100% - 2.5rem)');
    expect(last(end, 'margin-top')).toBe('2.5rem');
    expect(last(end, 'margin-inline-start')).toBe('auto');
    // Square from the base rule: the sheet's corners are in a range that stops below 900px.
    expect(last(end, 'border-radius')).toBeUndefined();
    expect(paperRules().media[FOOT]).toContain('height: auto');
    expect(paperRules().media['(min-width:390px)']).toBeUndefined();
  });

  it('is as wide as its content at the end when no width is given', () => {
    draw(dialog({ placement: placeByWidth() }));
    expect(last(paperRules().media['(min-width:900px)']!, 'width')).toBe('auto');
  });

  it('takes the whole screen from the dialog’s own margin and width limit', () => {
    draw(dialog({ placement: placeByWidth({ topOffset: 40 }) }));
    const { base } = paperRules();
    expect(last(base, 'margin')).toBe('0px');
    expect(last(base, 'max-width')).toBe('none');
    expect(last(base, 'max-height')).toBe('calc(100dvh - 2.5rem)');
  });

  it('keeps what the variant draws', () => {
    const plain = draw(dialog({ glow: true }));
    const glow = last(paperRules().base, 'box-shadow');
    plain.unmount();
    draw(dialog({ glow: true, placement: placeByWidth() }));
    expect(glow).toBeDefined();
    expect(last(paperRules().base, 'box-shadow')).toBe(glow);
  });

  it('leaves the scrolling to DialogContent when the Dialog has one', () => {
    draw(dialog({ placement: placeByWidth() }));
    expect(written()).toContain(':has(> .MuiDialogContent-root){overflow:hidden;}');
    // Actions scroll nothing: a raw body above them needs the paper to scroll.
    expect(written()).not.toContain('> .MuiDialogActions-root){overflow:hidden;}');
  });

  it('keeps the end panel inside the window and clear of a side inset', () => {
    draw(dialog({ placement: placeByWidth({ topOffset: 40, endWidth: 420 }) }));
    const end = paperRules().media['(min-width:900px)']!;
    expect(last(end, 'max-width')).toBe('100%');
    expect(last(end, 'max-height')).toBe('calc(100% - 2.5rem)');
    expect(written()).toContain('padding-right:env(safe-area-inset-right, 0px);');
  });

  it('lets a caller’s paper sx still win', () => {
    draw(dialog({ placement: placeByWidth(), PaperProps: { sx: { backgroundColor: 'rgb(1, 2, 3)' } } }));
    expect(last(paperRules().base, 'background-color')).toBe('rgb(1, 2, 3)');
  });

  it('writes nothing of its own without the prop', () => {
    draw(dialog());
    const { base, media } = paperRules();
    expect(last(base, 'width')).toBe('90vw');
    expect(media[FOOT]).toBeUndefined();
    expect(media['(min-width:900px)']).toBeUndefined();
  });

  it('keeps the same DOM with and without it', () => {
    const shape = () => document.querySelector('.MuiDialog-root')!.outerHTML.replace(/\s(?:class|id|aria-labelledby)="[^"]*"/g, '');
    const plain = draw(dialog());
    const without = shape();
    plain.unmount();
    draw(dialog({ placement: placeByWidth() }));
    expect(shape()).toBe(without);
  });

  it('still closes on Escape and the veil, and not when persistent', () => {
    const onClose = vi.fn();
    const view = draw(dialog({ placement: placeByWidth(), onClose }));
    fireEvent.keyDown(screen.getByTestId('d'), { key: 'Escape' });
    const veil = document.querySelector('.MuiDialog-container')!;
    fireEvent.mouseDown(veil);
    fireEvent.click(veil);
    expect(onClose).toHaveBeenCalledTimes(2);
    view.unmount();
    draw(dialog({ placement: placeByWidth(), onClose, persistent: true }));
    fireEvent.keyDown(screen.getByTestId('d'), { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it.each([
    [389, 'calc(100dvh - 2.5rem)', '100vw', '0'],
    [390, 'auto', '100vw', '16px 16px 0 0'],
    [899, 'auto', '100vw', '16px 16px 0 0'],
    [900, 'calc(100% - 2.5rem)', '26.25rem', '0'],
  ])('at %ipx is %s tall', (width, height, wide, corners) => {
    draw(dialog({ placement: placeByWidth({ topOffset: 40, endWidth: 420 }) }));
    const css = appliedAt(width);
    expect([last(css, 'height'), last(css, 'width'), last(css, 'border-radius')]).toEqual([height, wide, corners]);
  });

  it('takes any CSS length as the end width, and no offset as none', () => {
    draw(dialog({ placement: placeByWidth({ endWidth: '40vw' }) }));
    expect(last(appliedAt(900), 'width')).toBe('40vw');
    expect(last(appliedAt(389), 'height')).toBe('calc(100dvh - 0px)');
  });

  it.each(['0', ' 0 ', '0.0', '-0'])('reads a topOffset of %j as no offset, with a unit', (zero) => {
    draw(dialog({ placement: placeByWidth({ topOffset: zero }) }));
    expect(last(appliedAt(389), 'height')).toBe('calc(100dvh - 0px)');
    expect(last(appliedAt(900), 'height')).toBe('calc(100% - 0px)');
    expect(written()).toContain('max-height:min(90dvh, calc(100dvh - 0px));');
  });

  it('leaves an empty string as the caller wrote it', () => {
    draw(dialog({ placement: placeByWidth({ endWidth: '' }) }));
    expect(last(appliedAt(900), 'width')).not.toBe('0px');
  });

  it.each(['drawer', 'side-panel'] as const)('is ignored by %s, which places itself', (variant) => {
    draw(<Dialog open variant={variant} placement={placeByWidth()}>x</Dialog>);
    const drawerPaper = document.querySelector<HTMLElement>('.MuiDrawer-paper')!;
    expect(getComputedStyle(drawerPaper).width).not.toBe('100vw');
  });
});
