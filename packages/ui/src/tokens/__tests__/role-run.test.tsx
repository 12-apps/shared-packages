/**
 * A GRADIENT DRAWN IN ONE ROLE, STRAIGHT ON A FILLED SURFACE (FUT-8028): from a role's `main` to its `light` it can pass
 * through the very colour of a gradient Card or of a painted Box, and its middle disappears though both ends read. Every
 * step of it reads there no worse than as typed, and no worse than its own ends. On the page it stays as it was.
 */
import { cleanup, render, screen } from '@testing-library/react';
import * as React from 'react';
import { afterEach, describe, expect, it } from 'vitest';

import { exactSeen } from './measure';
import { Label } from '../../components/form/Label/Label';
import { PasswordStrength } from '../../components/form/PasswordStrength/PasswordStrength';
import { Slider } from '../../components/form/Slider/Slider';
import { Switch } from '../../components/form/Switch/Switch';
import { Box } from '../../components/layout/Box/Box';
import { Card } from '../../components/layout/Card/Card';
import { Blockquote } from '../../components/typography/Blockquote/Blockquote';
import { createTheme, type Theme, ThemeProvider, useTheme } from '../../mui/styles';
import { muiThemeOptionsFrom } from '../../provider/mui-bridge';
import { mix } from '../color';
import { surfaceAround } from '../page-around';
import { PT_BR_PASSWORD_STRENGTH_COPY } from '../../pt-BR';
import { roleRun } from '../role-run';
import { createUiTheme, type UiThemeOptions } from '../theme';

afterEach(cleanup);

const THEMES: [string, UiThemeOptions][] = [
  ['light', {}],
  ['dark', { mode: 'dark' }],
  ['light at 7', { contrast: { text: 7 } }],
  ['dark at 7', { mode: 'dark', contrast: { text: 7 } }],
];
const ROLES = ['primary', 'secondary', 'success', 'warning', 'danger'] as const;
type Role = (typeof ROLES)[number];
const paletteOf = (role: Role): 'primary' | 'secondary' | 'success' | 'warning' | 'error' => (role === 'danger' ? 'error' : role);
const nothing = (): void => undefined;

interface Part {
  draw: (color: Role) => React.ReactNode;
  /** The rules that paint the run, by their selector. */
  at: RegExp;
  as?: 'text';
}
const PARTS: Record<string, Part> = {
  'the track and thumb of a slider': { draw: (color) => <Slider gradient color={color} value={40} />, at: /slider-(?:track|thumb)/iu },
  'the shifting track of a slider': { draw: (color) => <Slider gradient variant="gradient" color={color} value={40} />, at: /slider-track(?!.*(?:before|after))/iu },
  'the ring of a quote': { draw: (color) => <Blockquote variant="bordered" color={color}>q</Blockquote>, at: /before/u },
  'the words of a label': { draw: (color) => <Label variant="gradient" color={color} onClick={nothing}>l</Label>, at: /./u, as: 'text' },
  'the track of a switch that is off': { draw: (color) => <Switch gradient color={color} checked={false} onChange={nothing} />, at: /^(?!.*checked).*switch-track/iu },
};
const drawn = (part: Part): React.ReactNode => ROLES.map((role) => <div key={role} data-testid={role}>{part.draw(role)}</div>);

/** The runs a part paints, each as its stops: every rule of its classes, whatever state it answers. */
const runsIn = (role: Role, { at }: Part): string[][] => {
  const classes = [...screen.getByTestId(role).querySelectorAll('[class]')].flatMap((node) => [...node.classList]).filter((name) => name.startsWith('css-'));
  return [...document.styleSheets]
    .flatMap((sheet) => [...sheet.cssRules])
    .filter((rule): rule is CSSStyleRule => 'selectorText' in rule)
    .filter(({ selectorText }) => at.test(selectorText) && classes.some((name) => selectorText.includes(name)))
    .flatMap(({ cssText }) => cssText.match(/linear-gradient\((?:[^()]|\([^)]*\))*\)/gu) ?? [])
    .map((run) => run.replace(/^linear-gradient/u, '').match(/#[\da-f]{3,8}\b|rgba?\([^)]+\)/giu) ?? [])
    .filter((stops) => new Set(stops).size > 1);
};
const STEPS = Array.from({ length: 51 }, (_, i) => i / 50);
const split = (color: string): [string, number] => {
  const [r, g, b, a = '1'] = color.match(/[\d.]+/gu) ?? [];
  return color.startsWith('rgba') ? [`rgb(${r}, ${g}, ${b})`, Number(a)] : [color, 1];
};
/** A step between two stops, their opacity stepping with them. */
const between = (from: string, to: string, t: number): string => {
  const [[a, over], [b, under]] = [split(from), split(to)];
  const [r, g, bl] = (mix(a, b, t).match(/^rgb/u) ? mix(a, b, t) : mix(mix(a, b, t), 'rgb(0, 0, 0)', 0)).match(/[\d.]+/gu) ?? [];
  return r === undefined || g === undefined || bl === undefined ? a : `rgba(${r}, ${g}, ${bl}, ${over + (under - over) * t})`;
};
/** What the weakest step of a run reads at on a ground. */
const weakest = (stops: readonly string[], ground: string): number =>
  Math.min(...stops.flatMap((stop, i) => (stops[i + 1] === undefined ? [stop] : STEPS.map((t) => between(stop, stops[i + 1]!, t)))).map((color) => exactSeen(color, ground)));

describe.each(THEMES)('a run in one role, %s', (_name, options) => {
  const ui = createUiTheme(options);
  const theme = createTheme(muiThemeOptionsFrom(ui));
  const asTyped = createTheme(muiThemeOptionsFrom(createUiTheme({ mode: ui.mode })));

  const on = (within: Theme, children: React.ReactNode, wrap: (children: React.ReactNode) => React.ReactNode = (child) => child): Theme => {
    const seen: Theme[] = [];
    const Read = (): null => {
      seen.push(useTheme());
      return null;
    };
    render(<ThemeProvider theme={within}>{wrap(<><Read />{children}</>)}</ThemeProvider>);
    return seen.at(-1)!;
  };
  /** On the Box go the roles it is not painted in: a role on its own colour shows nothing, typed or not. */
  const surfaces = {
    'a Card that lifts': (children: React.ReactNode) => <Card variant="gradient" interactive>{children}</Card>,
    'a painted Box': (children: React.ReactNode) => <Box bg="primary">{children}</Box>,
  };
  /** Every run of `now`, on every stop: no step under the ratio where it read more as typed, or where its own ends do. */
  const holds = (role: Role, now: string[][], typed: string[][], around: Theme, min: number): void => {
    const { grounds, typedOn } = surfaceAround(around)!;
    expect(now.length, `${role} runs`).toBeGreaterThan(0);
    now.forEach((stops, i) => grounds.forEach((ground, at) => {
      const reads = weakest(stops, ground);
      const was = weakest(typed[i]!, typedOn[at]!);
      const ends = Math.min(...stops.map((stop) => exactSeen(stop, ground)));
      const what = `${role} ${stops.join(' to ')} on ${ground} reads ${reads.toFixed(2)}`;
      expect(Math.min(min, was) - reads, `${what}, ${was.toFixed(2)} as typed`).toBeLessThan(0.02);
      expect(Math.min(min, ends) - reads, `${what}, its ends ${ends.toFixed(2)}`).toBeLessThan(0.02);
    }));
  };

  describe.each(Object.entries(surfaces))('on %s', (surface, wrap) => {
    const roles = ROLES.filter((role) => surface !== 'a painted Box' || role !== 'primary');

    it.each(Object.entries(PARTS))('%s', (_part, part) => {
      on(asTyped, drawn(part));
      const typed = Object.fromEntries(ROLES.map((role) => [role, runsIn(role, part)]));
      cleanup();
      const around = on(theme, drawn(part), wrap);
      for (const role of roles) holds(role, runsIn(role, part), typed[role]!, around, ui.contrast[part.as ?? 'nonText']);
    });
  });

  it('is the role as it is on the page', () => {
    for (const part of [PARTS['the ring of a quote']!, PARTS['the shifting track of a slider']!]) {
      on(theme, drawn(part));
      for (const role of ROLES) {
        const { main, light, dark } = theme.palette[paletteOf(role)];
        const [run = []] = runsIn(role, part);
        expect(run).toEqual(part.at.test(':before') ? [main, light] : [light, main, dark]);
      }
      cleanup();
    }
  });

  it('is not moved by the paper the steps of a password lie on', () => {
    on(theme, <div data-testid="primary"><PasswordStrength copy={PT_BR_PASSWORD_STRENGTH_COPY} value="aB1" variant="steps" /></div>);
    const { success, warning } = theme.palette;
    const runs = runsIn('primary', { draw: () => null, at: /./u }).filter((stops) => stops.every((stop) => stop.startsWith('#')));
    expect(runs.length).toBeGreaterThan(0);
    for (const run of runs) expect([[success.main, success.light], [warning.main, warning.light]]).toContainEqual(run);
  });

  it('is calculated once for a theme', () => {
    const around = on(theme, null, surfaces['a Card that lifts']);
    expect(roleRun(around, around.palette.primary, ['main', 'light'])).toBe(roleRun(around, around.palette.primary, ['main', 'light']));
  });
});
