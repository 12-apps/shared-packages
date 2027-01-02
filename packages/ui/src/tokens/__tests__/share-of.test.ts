import { describe, expect, it } from 'vitest';

import { alpha, isReadable, shareOf } from '../color';
import { glassOf, paneOf } from '../glass';
import { inkFor, quieter } from '../ink-for';
import { wordsAsTyped } from '../../components/layout/Box/box-colors';
import { inkOnPaint, markOnPaint, washOnPaint, wordOnPaint } from '../painted-ground';
import { createUiTheme } from '../theme';
import { heldOnFill, labelHere, markHere } from '../words-on-fill';

const READABLE = ['#36c', '#3366cc', '#3366cc80', 'rgb(20, 40, 200)', 'rgba(20, 40, 200, 0.5)', 'hsl(220, 60%, 50%)', 'hsla(220, 60%, 50%, 0.3)'];
const UNREADABLE = ['color(display-p3 0.2 0.4 0.9)', 'var(--brand)', 'transparent', 'red', 'oklch(0.6 0.2 250)'];
/** Those of them that cover what they are painted on. */
const OPAQUE = UNREADABLE.filter((color) => color !== 'transparent');

describe('shareOf', () => {
  it.each(READABLE)('is the same string as `alpha` for %s', (color) => {
    for (const share of [0, 0.07, 0.4, 1]) expect(shareOf(color, share)).toBe(alpha(color, share));
  });

  it.each(UNREADABLE)('leaves the share of %s to the browser', (color) => {
    expect(shareOf(color, 0.4)).toBe(`color-mix(in srgb, ${color} 40%, transparent)`);
  });

  it.each(['color(display-p3 1 0 0 / 0.08)', 'oklch(0.6 0.2 250 / 20%)', 'transparent', 'color-mix(in srgb, transparent 90%, transparent)', 'color-mix(in srgb, rgba(20, 40, 200, 0.2) 90%, transparent)'])('holds an ink on what shows through %s', (wash) => {
    const theme = createUiTheme({ mode: 'light' });
    expect(inkFor(theme, { ink: '#888888', on: [wash] })).toBe(inkFor(theme, { ink: '#888888' }));
    expect(inkOnPaint(theme, { ink: '#888888', paints: [wash] })).toBe(inkOnPaint(theme, { ink: '#888888' }));
  });

  it.each(['var(--brand)', 'color(display-p3 1 0 0 / 0.9)', 'oklch(0.6 0.2 250 / 90%)', 'color-mix(in srgb, red 90%, transparent)', 'color-mix(in srgb, red, transparent)'])('leaves an ink as asked on %s, until a colour that can be read covers it', (fill) => {
    const theme = createUiTheme({ mode: 'light' });
    for (const on of [[fill], [[fill, 'color-mix(in srgb, red 10%, transparent)']], [fill, 'rgba(0, 0, 0, 0.1)']]) {
      expect(inkFor(theme, { ink: '#888888', on })).toBe('#888888');
      expect(inkOnPaint(theme, { ink: '#888888', paints: on })).toBe('#888888');
    }
    expect(inkFor(theme, { ink: '#888888', on: [fill, '#ffffff'] })).toBe(inkFor(theme, { ink: '#888888', on: ['#ffffff'] }));
  });

  it.each(OPAQUE)('takes a pane of %s for see-through up to half of it, and for a cover from there', (color) => {
    const theme = createUiTheme({ mode: 'light' });
    const held = inkFor(theme, { ink: '#888888' });
    expect(held).not.toBe('#888888');
    expect(inkFor(theme, { ink: '#888888', on: [shareOf(color, 0.49)] })).toBe(held);
    expect(inkFor(theme, { ink: '#888888', on: [shareOf(color, 0.5)] })).toBe('#888888');
  });

  it('gives every reader the ink it asked with where no ground is known', () => {
    const theme = createUiTheme({ mode: 'light' });
    const inBox = wordsAsTyped(theme, '#1976d2');
    const on = ['var(--fill)'];
    expect(inkFor(theme, { ink: '#888888', on, quiet: true })).toBe(quieter('#888888'));
    expect(inkOnPaint(theme, { ink: '#888888', paints: on, fades: 0.5 })).toBe('#888888');
    for (const answer of [labelHere(inBox, '#888888', on), wordOnPaint(inBox, '#888888', on), heldOnFill(inBox, '#888888', on[0]), markHere(inBox, { main: '#888888' }, on), markOnPaint(inBox, { main: '#888888' }, on)]) expect(answer).toBe('#888888');
    expect(washOnPaint(inBox, { own: 'rgba(0, 0, 0, 0.04)', share: 0.04, paints: (wash) => [...on, wash], ink: () => '#888888' })).toBe('rgba(0, 0, 0, 0.04)');
  });

  it.each(UNREADABLE)('holds the ink over a faint pane of %s as if the pane were not there', (color) => {
    const theme = createUiTheme({ mode: 'light' });
    const pane = glassOf(paneOf(color, 0.4));
    expect(isReadable(pane)).toBe(false);
    for (const ink of ['#888888', theme.palette.text.primary]) expect(inkFor(theme, { ink, on: [[pane]] })).toBe(inkFor(theme, { ink }));
  });

  it.each(OPAQUE)('leaves the ink over a nearly opaque pane of %s as asked', (color) => {
    const theme = createUiTheme({ mode: 'dark' });
    for (const ink of ['#444444', theme.palette.text.primary]) expect(inkOnPaint(theme, { ink, paints: [[glassOf(paneOf(color, 0.95))]] })).toBe(ink);
  });
});
