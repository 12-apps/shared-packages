/**
 * A ROLE DRAWN AS A MARK ON A FILLED BOX (FUT-8028): the rim of a workflow's circle, the edge of a text area and what
 * an outlined MUI Alert draws read there no worse than the role as typed, whatever contrast the page calculated it for.
 */
import MuiAlert from '@mui/material/Alert/index.js';
import { cleanup, render, screen } from '@testing-library/react';
import * as React from 'react';
import { afterEach, describe, expect, it } from 'vitest';

import { exactSeen } from './measure';
import { Textarea } from '../../components/form/Textarea/Textarea';
import { Box } from '../../components/layout/Box/Box';
import { Card } from '../../components/layout/Card/Card';
import { WorkflowStep } from '../../components/utility/WorkflowStep/WorkflowStep';
import { createTheme, type Theme, ThemeProvider, useTheme } from '../../mui/styles';
import { muiThemeOptionsFrom } from '../../provider/mui-bridge';
import { tintOf, tintStep } from '../declared-role';
import { surfaceAround } from '../page-around';
import { createUiTheme, type UiThemeOptions } from '../theme';

afterEach(cleanup);

const THEMES: [string, UiThemeOptions][] = [
  ['light', {}],
  ['dark', { mode: 'dark' }],
  ['light at 7', { contrast: { text: 7 } }],
  ['dark at 7', { mode: 'dark', contrast: { text: 7 } }],
];
const BOXES = ['inverse', 'inverse-opaque', 'primary', 'secondary', 'success', 'warning', 'danger'] as const;
const ROLES = ['primary', 'success', 'warning', 'danger'] as const;
const SEVERITIES = ['success', 'info', 'warning', 'error'] as const;
type Role = 'primary' | (typeof SEVERITIES)[number];
const keyOf = (role: (typeof ROLES)[number]): Role => (role === 'danger' ? 'error' : role);

/** The colour the last rule for `state` writes on `node`'s border. */
const ruledEdge = (node: Element, state: string): string => {
  const rules = [...document.styleSheets].flatMap((sheet) => [...sheet.cssRules]).filter((rule): rule is CSSStyleRule => 'selectorText' in rule);
  const ruled = rules.filter((rule) => rule.selectorText.endsWith(state) && node.matches(rule.selectorText.slice(0, -state.length)));
  return ruled.at(-1)!.style.getPropertyValue('border-color');
};
const borderOf = (node: Element): string => getComputedStyle(node).borderTopColor;
const iconOf = (node: Element): string => getComputedStyle(node.querySelector('.MuiAlert-icon')!).color;
/** How far `drawn` reads on `ground` under what `typed` read on `was`, where it is under the number asked. */
const fall = (drawn: string, typed: string, ground: string, min: number, was = ground): number => Math.min(min, exactSeen(typed, was)) - exactSeen(drawn, ground);

describe.each(THEMES)('a role as a mark, %s', (_name, options) => {
  const ui = createUiTheme(options);
  const { text, nonText } = ui.contrast;
  const theme = createTheme(muiThemeOptionsFrom(ui));
  const inBox = (bg: (typeof BOXES)[number], held: React.ReactNode): string => {
    render(<ThemeProvider theme={theme}><Box bg={bg} data-testid="box">{held}</Box></ThemeProvider>);
    return getComputedStyle(screen.getByTestId('box')).backgroundColor;
  };
  /** Both sides of an edge: the Box around it, and the paper it frames, where it reads as the page's does. */
  const readsBothSides = (what: string, drawn: string, role: Role, ground: string, step: 'main' | 'dark' = 'main'): void => {
    const shades = theme.palette[role];
    const typed = step === 'main' ? tintOf(shades) : tintStep(shades, step);
    expect(fall(drawn, typed, ground, nonText), `${what} on the Box: ${typed} -> ${drawn} on ${ground}`).toBeLessThan(0.02);
    expect(fall(drawn, shades[step], theme.palette.background.paper, nonText), `${what} on its paper: ${drawn}`).toBeLessThan(0.02);
  };

  it.each(BOXES)('an active and a failed step on a %s Box', (bg) => {
    const steps = [{ id: 'a', title: 'a', status: 'current' as const }, { id: 'b', title: 'b', status: 'error' as const }];
    const ground = inBox(bg, ROLES.map((color) => (['default', 'outlined'] as const).map((variant) => (
      <WorkflowStep key={color + variant} data-testid={color + variant} color={color} variant={variant} steps={steps} interactive />
    ))));
    const circles = (id: string): Element[] => [...screen.getByTestId(id).querySelectorAll('[role="button"]')];
    for (const color of ROLES) {
      for (const variant of ['default', 'outlined']) readsBothSides(`${color} ${variant}`, borderOf(circles(color + variant)[0]!), keyOf(color), ground);
      readsBothSides(`${color} failed`, borderOf(circles(`${color}outlined`)[1]!), 'error', ground);
    }
  });

  it.each(BOXES)('a text area on a %s Box: failed, hovered, focused', (bg) => {
    const ground = inBox(bg, <>{ROLES.map((color) => <Textarea key={color} color={color} aria-label={color} />)}<Textarea error aria-label="failed" /></>);
    for (const color of ROLES) for (const state of [':hover', ':focus']) readsBothSides(`${color} ${state}`, ruledEdge(screen.getByLabelText(color), state), keyOf(color), ground);
    const failed = screen.getByLabelText('failed');
    readsBothSides('failed', borderOf(failed), 'error', ground);
    readsBothSides('failed hover', ruledEdge(failed, ':hover'), 'error', ground, 'dark');
  });

  const alerts = SEVERITIES.map((severity) => <MuiAlert key={severity} severity={severity} variant="outlined" data-testid={severity}>a</MuiAlert>);
  /** The icon, the edge and the words of each outlined Alert on `ground`, against the ones of the role as typed on `was`. */
  const alertsRead = (ground: string, was = ground): void => {
    for (const severity of SEVERITIES) {
      const drawn = screen.getByTestId(severity);
      const typed = createTheme({ palette: { mode: ui.mode, [severity]: { main: tintOf(theme.palette[severity]), light: tintStep(theme.palette[severity], 'light') } } });
      const { getByTestId, unmount } = render(<ThemeProvider theme={typed}><MuiAlert severity={severity} variant="outlined" data-testid="typed">a</MuiAlert></ThemeProvider>);
      const from = getByTestId('typed');
      const pairs: [string, string, string, number][] = [
        ['icon', iconOf(drawn), iconOf(from), nonText],
        ['edge', borderOf(drawn), borderOf(from), nonText],
        ['words', getComputedStyle(drawn).color, getComputedStyle(from).color, text],
      ];
      for (const [part, now, before, min] of pairs) expect(fall(now, before, ground, min, was), `${severity} ${part}: ${before} -> ${now} on ${ground}`).toBeLessThan(0.02);
      unmount();
    }
  };

  it.each(BOXES)('an outlined MUI Alert on a %s Box', (bg) => alertsRead(inBox(bg, alerts)));

  it.each(['transparent', 'hover', 'selected'] as const)('an outlined MUI Alert on a %s Box in a gradient Card', (bg) => {
    const seen: Theme[] = [];
    const Read = (): null => {
      seen.push(useTheme());
      return null;
    };
    render(<ThemeProvider theme={theme}><Card variant="gradient"><Box bg={bg}><Read />{alerts}</Box></Card></ThemeProvider>);
    const { grounds, typedOn } = surfaceAround(seen.at(-1)!)!;
    grounds.forEach((ground, i) => alertsRead(ground, typedOn[i]));
  });
});
