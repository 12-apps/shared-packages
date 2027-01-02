/**
 * The lines the tabs, the trail, the stepper, the workflow, the pages and the accordion draw, for both renderers (FUT-8234): each makes the
 * theme's number for a mark on what lies around it, and on the wash its part may lay on one side of it. The line of a step
 * still ahead is seen, and is never louder than the one of a step done.
 */
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { SETTINGS, type Setting, type Shell } from '../../../test-utils/__tests__/contrast-grid';
import { lineOn } from '../../../test-utils/__tests__/painted-words';
import { exactSeen } from '../../../tokens/__tests__/measure';
import { getContrastRatio } from '../../../tokens/color';
import { inkOn } from '../../../tokens/hold-contrast';
import type { UiTheme } from '../../../tokens/theme';
import { connectorInk } from '../../data-display/Stepper/Stepper.paint';
import { headerPaint, panelPaint } from '../../layout/Accordion/Accordion.paint';
import { pendingLine, stepMark } from '../../utility/WorkflowStep/WorkflowStep.paint';
import { linkCrumb } from '../Breadcrumbs/Breadcrumbs.paint';
import { paginationPaint } from '../Pagination/Pagination.paint';
import { closeLook, countLook, indicatorPaint, stripLine, tabGround } from '../Tabs/Tabs.inks';

/** A caller's own colour for the bar, which no theme solved. */
const STATED = '#f2c94c';
/** The least an idle line shows at, which the page's own does in every theme here. */
const SEEN = 1.2;
/** The theme's own divider, which tells no state: only its loudness is asked. */
const DIVIDER = 'the line under the tabs';

/** A mark, and the wash its part may lay on one side of it. */
type Mark = readonly [ink: string, beside?: string];

const tabHot = (theme: UiTheme): string => tabGround(theme, { variant: 'default', selected: true }).hot;
const minimal = (theme: UiTheme) => paginationPaint(theme, 'minimal', 'primary');
const dots = (theme: UiTheme) => paginationPaint(theme, 'dots', 'primary');

const MARKS: Record<string, (theme: UiTheme) => Mark> = {
  'the bar of a selected tab, where it starts': (theme) => [indicatorPaint(theme).from, tabHot(theme)],
  'the bar of a selected tab, where it ends': (theme) => [indicatorPaint(theme).to, tabHot(theme)],
  'the bar in a colour the caller states': (theme) => [indicatorPaint(theme, STATED).from, tabHot(theme)],
  'the line after a done step': (theme) => [connectorInk(theme, true)],
  'the line after a done workflow step': (theme) => [stepMark(theme, theme.palette.primary)],
  'the ring of a focused crumb': (theme) => [linkCrumb(theme, 'default').ring],
  'the ring of a focused accordion header': (theme) => [headerPaint(theme).focus.ring, headerPaint(theme).focus.ground],
  'the line under the current page': (theme) => [minimal(theme).line, minimal(theme).idle.wash],
  'the dot of the current page': (theme) => [dots(theme).current.fill],
};

/** Each idle line with the lit one it lies beside. */
const IDLE: Record<string, (theme: UiTheme) => readonly [idle: string, lit: string]> = {
  'the line before a step': (theme) => [connectorInk(theme, false), connectorInk(theme, true)],
  'the line before a workflow step': (theme) => [pendingLine(theme, theme.palette.primary), stepMark(theme, theme.palette.primary)],
  [DIVIDER]: (theme) => [stripLine(theme), indicatorPaint(theme).from],
  'the dot of another page': (theme) => [dots(theme).idle.ground, dots(theme).current.fill],
  'the dot of another page, pointed at': (theme) => [dots(theme).idle.wash, dots(theme).current.fill],
};

/** The line to a step still ahead shows most of the way to a mark's number on a `Box`, where the page's grey did or did not by chance. */
const AHEAD = ['the line before a step', 'the line before a workflow step'];
const aheadAt = ({ nonText }: Setting, place: string): number => (place.endsWith('Box') ? nonText / 1.65 : SEEN);

/** A mark that changes while it is pointed at or pressed: at rest, then, and the colour its role is typed in. */
const HELD: Record<string, (theme: UiTheme) => readonly [rest: string, held: string, typed: string]> = {
  'the dot of the current page': (theme) => [dots(theme).current.fill, dots(theme).current.hover, theme.palette.primary.main],
  'the line round a bordered panel': (theme) => [panelPaint(theme).bordered.line, panelPaint(theme).bordered.marked, theme.palette.primary.main],
};
/** The least a mark changes by: what the theme's own hover does on a page, and on a fill what it did before its rest shade was held there. */
const heldStep = (place: string): number => (place === 'filled Box' || place === 'danger Box' ? 1.49 : 1.2);

const TAB = { variant: 'default', selected: false, hot: false } as const;
/** A pane a part lays under its words, at rest, under a pointer or under the keyboard. */
const PANES: Record<string, (theme: UiTheme) => string> = {
  'an idle enclosed tab': (theme) => tabGround(theme, { variant: 'enclosed', selected: false }).rest,
  'an idle enclosed tab, pointed at': (theme) => tabGround(theme, { variant: 'enclosed', selected: false }).hot,
  'a tab, pointed at': (theme) => tabGround(theme, TAB).hot,
  'an idle pill, pointed at': (theme) => tabGround(theme, { variant: 'pills', selected: false }).hot,
  'a count': (theme) => countLook(theme, 'neutral', theme.palette.danger, TAB).ground,
  'a count that warns': (theme) => countLook(theme, 'warning', theme.palette.danger, TAB).ground,
  'the close of a tab, pointed at': (theme) => closeLook(theme, theme.palette.warning, TAB).hot.ground,
  'a page, pointed at': (theme) => paginationPaint(theme, 'default', 'primary').idle.wash,
  'a minimal page, pointed at': (theme) => minimal(theme).idle.wash,
  'a crumb, pointed at': (theme) => linkCrumb(theme, 'default').hover.ground,
  'a crumb, pressed': (theme) => linkCrumb(theme, 'default').pressed.ground,
  'a crumb, focused': (theme) => linkCrumb(theme, 'default').focus.ground,
  'an accordion header, focused': (theme) => headerPaint(theme).focus.ground,
};
/** The least a pane shows at on a tint, and the most it does on any `Box`: a solved wash is the page's tint, which a tint hides and a dark fill makes a second fill of. */
const PANE = { seen: 1.035, quiet: 1.7 };
/** On a fill no word reads at 7 over a quiet pane, so an idle enclosed tab lays a slab there: still a pane, under the number of a word. */
const SLAB = 4.1;
const quietest = (name: string, { text }: Setting, place: string): number => (text === 7 && !place.includes('tint') && name.includes('enclosed') ? SLAB : PANE.quiet);

/** Whether any one ink makes the number on all of `grounds`: a wash on a fill between light and dark can leave none at 7, and the line is then held at rest. */
const oneInkHolds = ({ nonText }: Setting, grounds: readonly string[]): boolean =>
  ['#000000', '#ffffff'].some((ink) => grounds.every((ground) => getContrastRatio(ink, ground) >= nonText));

const Line = ({ name, ink, beside }: { name: string; ink: string; beside?: string }) => (
  <div style={{ backgroundColor: beside }}>
    <div data-line={name} style={{ backgroundColor: ink }} />
  </div>
);

export const marksShow = (shell: Shell, useTheme: () => unknown): void => {
  /** Draws each line with the theme the place hands its children. */
  const Lines = () => {
    const theme = useTheme() as UiTheme;
    return (
      <>
        {Object.entries(MARKS).map(([name, of]) => {
          const [ink, beside] = of(theme);
          return [<Line key={name} name={name} ink={ink} />, beside ? <Line key={`${name}, wash`} name={`${name}, on its wash`} ink={ink} beside={beside} /> : null];
        })}
        {Object.entries(IDLE).map(([name, of]) => {
          const [idle, lit] = of(theme);
          return [<Line key={name} name={`idle: ${name}`} ink={idle} />, <Line key={`${name}, lit`} name={`lit: ${name}`} ink={lit} />];
        })}
        {Object.entries(HELD).map(([name, of]) => of(theme).map((ink, at) => <Line key={`${name} ${at}`} name={`held: ${name} ${at}`} ink={ink} />))}
        {Object.entries(PANES).map(([name, of]) => (
          <Line key={name} name={`pane: ${name}`} ink={of(theme)} />
        ))}
      </>
    );
  };
  const read = ({ theme }: Setting, place: string) => {
    render(shell.wrap(theme, shell.places[place]?.(<Lines />)));
    return [...document.querySelectorAll('[data-line]')].map((line) => ({
      name: line.getAttribute('data-line') ?? '',
      ...lineOn(line, theme.palette.background.default, ['background-color']),
    }));
  };

  afterEach(cleanup);
  describe.each(SETTINGS)('$name', (setting) => {
    it.each(Object.keys(shell.places))('every line shows on the %s', (place) => {
      const lines = read(setting, place).filter(({ name }) => !/^(idle|lit|pane|held): /.test(name));
      expect(lines.length).toBeGreaterThan(Object.keys(MARKS).length);
      const faint = lines
        .filter(({ name }) => !name.endsWith(', on its wash') || oneInkHolds(setting, lines.filter((line) => name.startsWith(line.name)).flatMap(({ grounds }) => grounds)))
        .filter(({ ratio, best }) => ratio < Math.min(setting.nonText, best) - 0.005)
        .map(({ name, ink, grounds, ratio }) => `${name} ${ratio.toFixed(2)}: ${ink} on ${grounds.join(' / ')}`);
      expect(faint).toEqual([]);
    });

    it.each(Object.keys(shell.places))('every idle line is seen on the %s, and quieter than the lit one', (place) => {
      const ratios = new Map(read(setting, place).map(({ name, ratio }) => [name, ratio]));
      const wrong = Object.keys(IDLE).flatMap((name) => {
        const [idle = 0, lit = 0] = [ratios.get(`idle: ${name}`), ratios.get(`lit: ${name}`)];
        const least = AHEAD.includes(name) ? aheadAt(setting, place) : SEEN;
        return (idle >= least || name === DIVIDER) && idle <= lit ? [] : [`${name} ${idle.toFixed(2)}, lit ${lit.toFixed(2)}`];
      });
      expect(wrong).toEqual([]);
    });

    it.each(Object.keys(shell.places))('a mark that is held changes on the %s, and is not lost', (place) => {
      const lines = new Map(read(setting, place).map((line) => [line.name, line]));
      const wrong = Object.keys(HELD).flatMap((name) => {
        const [rest, held, typed] = [0, 1, 2].map((at) => lines.get(`held: ${name} ${at}`));
        if (!rest || !held || !typed) return [`${name}: not drawn`];
        const change = Math.max(...held.grounds.map((ground) => exactSeen(inkOn(rest.ink, ground), inkOn(held.ink, ground))));
        // What the line round a panel reads at has its own case below: it has the panel's paper on one side.
        const least = name.includes('panel') ? 0 : Math.min(setting.nonText, typed.ratio, held.best) - 0.005;
        return change >= heldStep(place) && held.ratio >= least ? [] : [`${name}: ${held.ink} changes by ${change.toFixed(2)} and reads ${held.ratio.toFixed(2)}, typed ${typed.ratio.toFixed(2)}`];
      });
      expect(wrong).toEqual([]);
    });

    it.each(Object.keys(shell.places))('the line round a bordered panel that is held shows on the %s and on its paper', (place) => {
      const held = read(setting, place).find(({ name }) => name === 'held: the line round a bordered panel 1');
      const sides = [...(held?.grounds ?? []), setting.theme.palette.background.paper];
      const worst = (ink: string): number => Math.min(...sides.map((side) => exactSeen(ink, side)));
      // A fill between light and dark leaves no ink that shows on it and on the paper: then it is as good as white or black.
      expect(worst(held?.ink ?? '')).toBeGreaterThanOrEqual(Math.min(3, Math.max(worst('#ffffff'), worst('#000000'))) - 0.005);
    });

    it.each(Object.keys(shell.places).filter((place) => place.endsWith('Box')))('every pane is a quiet one on the %s, and seen on a tint', (place) => {
      const panes = read(setting, place).filter(({ name }) => name.startsWith('pane: '));
      expect(panes).toHaveLength(Object.keys(PANES).length);
      const least = place.includes('tint') ? PANE.seen : 0;
      const wrong = panes.filter(({ name, ratio }) => ratio < least || ratio > quietest(name, setting, place)).map(({ name, ink, ratio }) => `${name} ${ratio.toFixed(2)}: ${ink}`);
      expect(wrong).toEqual([]);
    });
  });
};
