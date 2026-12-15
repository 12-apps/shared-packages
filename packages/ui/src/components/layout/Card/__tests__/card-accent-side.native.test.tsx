/**
 * FUT-7027 on the NATIVE half of `Card`: the `primary` tone, the all-round ring
 * and the dashed border, in the numbers the web draws (2px ring, 1px dashed
 * `text.secondary`). The FUT-7008 start edge is `Card.accent.native.test.tsx`,
 * unedited.
 */
import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { accentCardLook, accentEdgeStripLook, Card, dashedCardLook } from '../Card.native';
import { createUiTheme } from '../../../../tokens/theme';

const theme = createUiTheme();

describe('Card accent tones (native)', () => {
  it('paints the primary tone as the start edge', () => {
    expect(accentCardLook(theme, 'primary').borderLeftColor).toBe(theme.palette.primary.main);
    expect(accentCardLook(theme, 'primary').borderLeftWidth).toBe(4);
  });
});

describe('Card accentSide="all" (native)', () => {
  it('draws one 2px ring in the accent colour, with no separate edge', () => {
    const look = accentCardLook(theme, 'error', 'paper', { side: 'all' });
    expect(look).toMatchObject({ borderWidth: 2, borderStyle: 'solid', borderColor: theme.palette.danger.main });
    expect(look).not.toHaveProperty('borderLeftWidth');
    expect(look).not.toHaveProperty('borderLeftColor');
  });

  it('keeps the accent ground, corner and padding', () => {
    const look = accentCardLook(theme, 'primary', 'transparent', { side: 'all' });
    expect(look).toMatchObject({
      borderRadius: theme.radius.md * 1.5,
      paddingVertical: 14,
      paddingHorizontal: 16,
      backgroundColor: 'transparent',
      boxShadow: [],
    });
  });

  it('is the start edge when asked for explicitly, the same object as the default', () => {
    expect(accentCardLook(theme, 'warning', 'paper', { side: 'start' })).toEqual(accentCardLook(theme, 'warning'));
  });

  it('paints the ring on the rendered card and keeps the props off the view', () => {
    render(<Card accent="primary" accentSide="all" dataTestId="all">x</Card>);
    const card = screen.getByTestId('all');
    expect(card).toHaveStyle({ borderTopWidth: '2px', borderLeftWidth: '2px', borderTopStyle: 'solid' });
    expect(card).not.toHaveAttribute('accentSide');
    expect(card).not.toHaveAttribute('dashed');
  });
});

describe('Card dashed (native)', () => {
  it('draws a plain card\'s border 1px dashed in text.secondary', () => {
    expect(dashedCardLook(theme)).toEqual({
      borderWidth: 1,
      borderStyle: 'dashed',
      borderColor: theme.palette.text.secondary,
    });
    render(<Card dashed dataTestId="paper">x</Card>);
    expect(screen.getByTestId('paper')).toHaveStyle({ borderTopStyle: 'dashed', borderTopWidth: '1px' });
  });

  it('keeps a dashed accent card\'s border UNIFORM, so a device dashes it, and draws the edge as a strip', () => {
    // iOS and Android dash a border only when every side has the same width and colour.
    const look = accentCardLook(theme, 'info', 'paper', { dashed: true });
    expect(look).toMatchObject({ borderWidth: 1, borderStyle: 'dashed', borderColor: theme.palette.text.secondary });
    for (const side of ['Left', 'Right', 'Top', 'Bottom', 'Start', 'End'] as const) {
      expect(look).not.toHaveProperty(`border${side}Width`);
      expect(look).not.toHaveProperty(`border${side}Color`);
    }
    // The content sits where the web's 4px edge + 16px padding put it.
    expect(look.paddingLeft).toBe(16 + 4 - 1);
    expect(accentEdgeStripLook(theme, 'info', { dashed: true })).toMatchObject({
      position: 'absolute',
      left: -1,
      top: -1,
      bottom: -1,
      width: 4,
      backgroundColor: theme.palette.info.main,
    });
  });

  it('draws no strip unless the start-side card is dashed', () => {
    expect(accentEdgeStripLook(theme, 'info')).toBeNull();
    expect(accentEdgeStripLook(theme, 'info', { side: 'all', dashed: true })).toBeNull();
  });

  it('renders a dashed accent card with one uniform dashed border and the solid edge strip', () => {
    render(<Card accent="primary" dashed dataTestId="ds">x</Card>);
    const card = screen.getByTestId('ds');
    const painted = getComputedStyle(card);
    const sides = ['top', 'right', 'bottom', 'left'].map((side) => [
      painted.getPropertyValue(`border-${side}-width`),
      painted.getPropertyValue(`border-${side}-style`),
      painted.getPropertyValue(`border-${side}-color`),
    ]);
    expect(new Set(sides.map((side) => side.join('|'))).size).toBe(1);
    expect(sides[0]).toEqual(['1px', 'dashed', expect.any(String)]);
    expect(screen.getByTestId('ds-accent-edge')).toHaveStyle({ position: 'absolute', width: '4px' });
  });

  it('dashes the ring in the accent colour under accentSide="all"', () => {
    expect(accentCardLook(theme, 'success', 'paper', { side: 'all', dashed: true })).toMatchObject({
      borderWidth: 2,
      borderStyle: 'dashed',
      borderColor: theme.palette.success.main,
    });
  });

  it('leaves a card without dashed as it was', () => {
    render(<Card dataTestId="plain">x</Card>);
    expect(screen.getByTestId('plain')).not.toHaveStyle({ borderTopStyle: 'dashed' });
  });
});
