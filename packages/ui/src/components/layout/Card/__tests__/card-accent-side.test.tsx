/**
 * FUT-7027 on the WEB half of `Card`: the `primary` accent tone, the all-round
 * ring (`accentSide="all"`) and the dashed border (`dashed`). The start-side
 * accent FUT-7008 drew is `Card.accent.test.tsx`, unedited.
 */
import { createTheme, ThemeProvider } from '@mui/material/styles/index.js';
import { cleanup, render, screen } from '@testing-library/react';
import * as React from 'react';
import { afterEach, describe, expect, it } from 'vitest';

import { accentCardSx, Card } from '../Card';

afterEach(cleanup);

const theme = createTheme();

/** The four sides' width, style and colour, as emotion painted them. */
type Side = [string, string, string];

function sides(el: HTMLElement): { top: Side; right: Side; bottom: Side; left: Side } {
  const painted = getComputedStyle(el);
  const side = (name: 'Top' | 'Right' | 'Bottom' | 'Left'): Side => [
    painted.getPropertyValue(`border-${name.toLowerCase()}-width`),
    painted.getPropertyValue(`border-${name.toLowerCase()}-style`),
    painted.getPropertyValue(`border-${name.toLowerCase()}-color`),
  ];
  return { top: side('Top'), right: side('Right'), bottom: side('Bottom'), left: side('Left') };
}

/** A palette colour as the computed style spells it. */
function rgb(colour: string): string {
  const probe = document.createElement('div');
  probe.style.color = colour;
  document.body.appendChild(probe);
  const out = getComputedStyle(probe).color;
  probe.remove();
  return out;
}

/** The `:hover` rule emotion emitted for the card's own class, whitespace removed. */
function hoverRuleOf(el: HTMLElement): string {
  const classes = Array.from(el.classList).filter((name) => name.startsWith('css-'));
  const rules = Array.from(document.querySelectorAll('style'))
    .flatMap((tag) => Array.from(tag.sheet?.cssRules ?? []))
    .map((rule) => rule.cssText.replace(/\s+/g, ''))
    .filter((text) => classes.some((name) => text.startsWith(`.${name}:hover`)));
  return rules.join('');
}

describe('Card accent tones (web)', () => {
  it('draws the primary tone as the start edge, like every other tone', () => {
    render(<Card accent="primary" dataTestId="p">x</Card>);
    const { left, top } = sides(screen.getByTestId('p'));
    expect(left).toEqual(['0.25rem', 'solid', rgb(theme.palette.primary.main)]);
    expect(top).toEqual(['1px', 'solid', rgb(theme.palette.divider)]);
  });
});

describe('Card accentSide="all" (web)', () => {
  it('draws one 2px ring all round in the accent colour, with no separate edge', () => {
    render(<Card accent="error" accentSide="all" dataTestId="late">x</Card>);
    const ring = ['0.125rem', 'solid', rgb(theme.palette.error.main)];
    expect(sides(screen.getByTestId('late'))).toEqual({ top: ring, right: ring, bottom: ring, left: ring });
  });

  it('keeps the accent card ground, corner and padding', () => {
    render(<Card accent="primary" accentSide="all" dataTestId="all">x</Card>);
    const painted = getComputedStyle(screen.getByTestId('all'));
    expect([painted.borderRadius, painted.paddingTop, painted.paddingLeft, painted.boxShadow]).toEqual([
      '6px',
      '14px',
      '16px',
      'none',
    ]);
  });

  it('is the start edge when asked for explicitly, the same object as the default', () => {
    expect(accentCardSx(theme, 'warning', 'paper', { side: 'start' })).toEqual(accentCardSx(theme, 'warning'));
  });

  it('is ignored without an accent and never reaches the DOM', () => {
    render(<Card accentSide="all" dashed={false} dataTestId="plain">x</Card>);
    const card = screen.getByTestId('plain');
    expect(card).not.toHaveAttribute('accentSide');
    expect(card).not.toHaveAttribute('accentside');
    expect(card).not.toHaveAttribute('dashed');
    expect(getComputedStyle(card).borderLeftWidth).not.toBe('0.125rem');
  });

  it('takes the host theme\'s colour', () => {
    const host = createTheme({ palette: { primary: { main: '#00695c' } } });
    render(
      <ThemeProvider theme={host}>
        <Card accent="primary" accentSide="all" dataTestId="host">x</Card>
      </ThemeProvider>,
    );
    expect(sides(screen.getByTestId('host')).top[2]).toBe(rgb('#00695c'));
  });
});

describe('Card dashed (web)', () => {
  it('draws a plain card\'s border 1px dashed in text.secondary', () => {
    render(<Card dashed dataTestId="paper">x</Card>);
    // 1px at the 16px root: drawn through the type scale, as the start edge is.
    const edge = ['0.0625rem', 'dashed', rgb(theme.palette.text.secondary)];
    expect(sides(screen.getByTestId('paper'))).toEqual({ top: edge, right: edge, bottom: edge, left: edge });
  });

  it('dashes an outlined card\'s border too', () => {
    render(<Card variant="outlined" dashed dataTestId="o">x</Card>);
    expect(sides(screen.getByTestId('o')).bottom).toEqual(['0.0625rem', 'dashed', rgb(theme.palette.text.secondary)]);
  });

  it('dashes an accent card\'s hairline and keeps its start edge solid', () => {
    render(<Card accent="info" dashed dataTestId="ai">x</Card>);
    const { top, left } = sides(screen.getByTestId('ai'));
    expect(top).toEqual(['0.0625rem', 'dashed', rgb(theme.palette.text.secondary)]);
    expect(left).toEqual(['0.25rem', 'solid', rgb(theme.palette.info.main)]);
  });

  it('dashes the ring in the accent colour under accentSide="all"', () => {
    render(<Card accent="success" accentSide="all" dashed dataTestId="ring">x</Card>);
    const ring = ['0.125rem', 'dashed', rgb(theme.palette.success.main)];
    expect(sides(screen.getByTestId('ring'))).toEqual({ top: ring, right: ring, bottom: ring, left: ring });
  });

  it.each(['outlined', 'glass', 'elevated'] as const)('keeps a %s card dashed in text.secondary on hover', (variant) => {
    render(<Card variant={variant} dashed dataTestId={`h-${variant}`}>x</Card>);
    const hover = hoverRuleOf(screen.getByTestId(`h-${variant}`));
    expect(hover).toContain('border-style:dashed');
    expect(hover).toContain(`border-color:${theme.palette.text.secondary.replace(/\s+/g, '')}`);
    // The dashed longhands come after the glass hover's `border` shorthand, so they win.
    expect(hover.lastIndexOf('border-style:dashed')).toBeGreaterThan(hover.lastIndexOf('border:'));
  });

  it('keeps an interactive outlined dashed card\'s primary hover border, dashed', () => {
    render(<Card variant="outlined" interactive dashed dataTestId="hi">x</Card>);
    const hover = hoverRuleOf(screen.getByTestId('hi'));
    expect(hover).toContain('border-style:dashed');
    expect(hover).toContain(`border-color:${theme.palette.primary.main.replace(/\s+/g, '')}`);
  });

  it('leaves a caller\'s sx last', () => {
    render(<Card dashed sx={{ borderColor: 'warning.main' }} dataTestId="sx">x</Card>);
    expect(sides(screen.getByTestId('sx')).top[2]).toBe(rgb(theme.palette.warning.main));
  });
});
