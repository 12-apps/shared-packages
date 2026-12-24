import { cleanup, render, screen, within } from '@testing-library/react';
import * as React from 'react';
import { afterEach, describe, expect, it } from 'vitest';

import { alpha, createTheme, ThemeProvider, useTheme, type Theme } from '../../../../mui/styles';
import { muiThemeOptionsFrom } from '../../../../provider/mui-bridge';
import { exactSeen } from '../../../../tokens/__tests__/measure';
import { tintOf } from '../../../../tokens/declared-role';
import { inkOn } from '../../../../tokens/hold-contrast';
import { createUiTheme, type UiThemeOptions } from '../../../../tokens/theme';
import { Badge } from '../../../data-display/Badge';
import { Chip } from '../../../data-display/Chip';
import { FLEET, FLEET_COPY } from '../../../data-display/FleetMap/FleetMap.fixtures';
import { FleetRoster } from '../../../data-display/FleetMap/FleetRoster';
import { Button } from '../../../form/Button';
import { Toggle } from '../../../form/Toggle';
import { Modal } from '../../../feedback/Modal';
import { Tabs } from '../../../navigation/Tabs';
import { Text } from '../../../typography/Text';
import { Box } from '../../Box';
import { Panel } from '../../Panel';
import { RowButton } from '../../RowButton';
import { Card, CardHeader } from '../Card';
import { cardGradient } from '../Card.gradient';
import { cardInk, cardSurface } from '../Card.look.native';

afterEach(cleanup);

/** The declarations emotion wrote for the element's own classes, for `suffix` (`''` or `':hover'`). */
const rulesOf = (element: HTMLElement, suffix: string): string => {
  const css = Array.from(document.querySelectorAll('style'), (s) => s.textContent ?? '').join('\n');
  return Array.from(element.classList).flatMap((name) => css.split(`.${name}${suffix}{`).slice(1).map((rest) => rest.split('}')[0])).join(';');
};
/** The value of the last `name` the element's rules write. */
const written = (element: HTMLElement, suffix: string, name: string): string =>
  [...rulesOf(element, suffix).matchAll(new RegExp(`(?:^|;)${name}:([^;]+)`, 'g'))].at(-1)?.[1] ?? '';

const THEMES: Record<string, UiThemeOptions> = {
  light: {},
  dark: { mode: 'dark' },
  'light at 7': { contrast: { text: 7 } },
  'dark at 7': { mode: 'dark', contrast: { text: 7 } },
  'a see-through brand': { palette: { primary: 'rgba(21, 101, 192, 0.4)' } },
  'a pale brand': { palette: { primary: '#A7F3D0', secondary: '#FDE68A' } },
};
const near = 0.001;
/** `fill` over `ground`: a quiet button at rest paints nothing. */
const laid = (fill: string, ground: string): string => (fill === 'transparent' ? ground : inkOn(fill, ground));
/** The most a wash can show on `ground`: its own colour laid whole, which a pale stop needs all of. */
const full = (wash: string, ground: string): number => exactSeen(alpha(wash, 1), ground);
const QUIET = [['outline', 'danger'], ['outline', 'neutral'], ['outline', 'primary'], ['ghost', 'primary'], ['text', 'success'], ['glass', 'primary']] as const;

describe('gradient Card, calculated on the theme (FUT-8028)', () => {
  it.each(Object.entries(THEMES))('%s: one ink reads on every stop, at rest and hovered, web and native', (_name, options) => {
    const ui = createUiTheme(options);
    for (const roles of [[ui.palette.primary, ui.palette.secondary], [ui.palette.primary]]) {
      const { ink, rest, hover } = cardGradient(ui, roles, true);
      for (const stop of [...rest, ...hover]) expect(exactSeen(ink, stop)).toBeGreaterThanOrEqual(ui.contrast.text - near);
    }
    const native = cardSurface(ui, 'gradient', true);
    const { ink, rest, hover } = cardGradient(ui, [ui.palette.primary], true);
    expect([native.surface.backgroundColor, native.hover.backgroundColor, cardInk(ui, 'gradient', true)]).toEqual([rest[0], hover[0], ink]);
  });

  it.each([['light', '#6366F1', '#8B5CF6'], ['dark', '#818CF8', '#A78BFA']] as const)('the %s stock stops stay as typed under a dark ink, which the hover keeps', (mode, primary, secondary) => {
    const ui = createUiTheme({ mode });
    const { ink, rest, hover } = cardGradient(ui, [ui.palette.primary, ui.palette.secondary], true);
    expect(rest.map((stop) => stop.toUpperCase())).toEqual([primary, secondary]);
    expect(exactSeen(ink, '#ffffff')).toBeGreaterThan(exactSeen(ink, '#000000'));
    for (const [i, stop] of hover.entries()) expect(exactSeen(ink, stop)).toBeGreaterThan(exactSeen(ink, rest[i] ?? stop));
  });

  it('a stop that has to move for its ink stops at the nearest shade, and its hover does not sink into the page', () => {
    for (const main of [undefined, '#00A859', '#c65d00']) {
      const ui = createUiTheme({ contrast: { text: 7 }, ...(main ? { palette: { primary: main } } : {}) });
      const { ink, rest, hover } = cardGradient(ui, [ui.palette.primary, ui.palette.secondary], true);
      for (const stop of [...rest, ...hover]) {
        expect(exactSeen(ink, stop), `${ink} on ${stop}`).toBeGreaterThanOrEqual(ui.contrast.text - near);
        expect(exactSeen(stop, '#ffffff'), stop).toBeGreaterThanOrEqual(2.95);
      }
    }
    const green = createUiTheme({ palette: { primary: '#00A859' } });
    const { rest, hover } = cardGradient(green, [green.palette.primary], true);
    expect(exactSeen(hover[0] ?? '', '#ffffff')).toBeGreaterThanOrEqual(Math.min(3, exactSeen(rest[0] ?? '', '#ffffff')));
  });

  it.each(Object.entries(THEMES))("%s: the header's subtitle reads on the web Card's stops", (_name, options) => {
    const ui = createUiTheme(options);
    const { rest, hover } = cardGradient(ui, [ui.palette.primary, ui.palette.secondary], true);
    render(<ThemeProvider theme={createTheme(muiThemeOptionsFrom(ui))}><Card variant="gradient" interactive><CardHeader title="t" subtitle="s" /></Card></ThemeProvider>);
    const ink = written(screen.getByText('s'), '', 'color');
    for (const stop of [...rest, ...hover]) expect(exactSeen(ink, stop)).toBeGreaterThanOrEqual(ui.contrast.text - near);
  });

  it('keeps the ink the host stated where it reads on every stop', () => {
    const role = (main: string) => ({ main, contrastText: '#FFF7ED' });
    const ui = createUiTheme();
    expect(cardGradient(ui, [role('#1565C0'), role('#4C1D95')], false).ink).toBe('#FFF7ED');
  });

  it('paints a stop as typed where the ink already reads on it', () => {
    const ui = createUiTheme({ palette: { primary: '#1565C0', secondary: '#4C1D95' } });
    expect(cardGradient(ui, [ui.palette.primary, ui.palette.secondary], false).rest).toEqual(['#1565C0', '#4C1D95']);
  });

  it.each(Object.entries(THEMES))('%s: what the web Card holds is calculated on its stops', (_name, options) => {
    const ui = createUiTheme(options);
    const { text, nonText } = ui.contrast;
    const seen: { theme?: Theme } = {};
    const Probe = () => { seen.theme = useTheme(); return null; };
    render(
      <ThemeProvider theme={createTheme(muiThemeOptionsFrom(ui))}>
        <Card variant="gradient" interactive>
          <Probe />
          <Button color="neutral" dataTestId="neutral">a</Button>
          <Button color="primary" dataTestId="primary">b</Button>
          {QUIET.map(([variant, color]) => <Button key={variant + color} color={color} variant={variant} dataTestId={variant + color}>c</Button>)}
        </Card>
      </ThemeProvider>,
    );
    const { grounds = [] } = seen.theme ?? {};
    expect(grounds.length).toBeGreaterThan(1);
    for (const id of ['neutral', 'primary']) {
      const button = screen.getByTestId(id);
      for (const suffix of ['', ':hover']) {
        const fill = written(button, suffix, 'background-color');
        expect(exactSeen(written(button, '', 'color'), fill), `${id}${suffix}`).toBeGreaterThanOrEqual(text - near);
        for (const ground of grounds) expect(exactSeen(fill, ground), `${id}${suffix} on ${ground}`).toBeGreaterThanOrEqual(nonText - near);
      }
    }
    for (const [variant, color] of QUIET) {
      const button = screen.getByTestId(variant + color);
      const label = written(button, '', 'color');
      const hovered = written(button, ':hover', 'color') || label;
      for (const ground of grounds) {
        const washed = laid(written(button, ':hover', 'background-color'), ground);
        expect(exactSeen(label, laid(written(button, '', 'background-color'), ground)), `${variant} ${color}`).toBeGreaterThanOrEqual(text - near);
        expect(exactSeen(hovered, washed), `${variant} ${color} hovered`).toBeGreaterThanOrEqual(text - near);
        if (variant !== 'outline') continue;
        expect(exactSeen(written(button, '', 'border').replace('1px solid ', ''), ground), `${color} line`).toBeGreaterThanOrEqual(nonText - near);
        expect(exactSeen(written(button, ':hover', 'border-color'), washed), `${color} line hovered`).toBeGreaterThanOrEqual(nonText - near);
      }
    }
  });

  it.each(Object.entries(THEMES))("%s: the text and the soft controls read on the stops of the web Card, and any other part gets the roles as typed, or calculated where a stop that moved would cost them", (_name, options) => {
    const ui = createUiTheme(options);
    const seen: { theme?: Theme } = {};
    const Probe = () => { seen.theme = useTheme(); return null; };
    const page = createTheme(muiThemeOptionsFrom(ui));
    render(
      <ThemeProvider theme={page}>
        <Card variant="gradient">
          <Probe />
          <Toggle value="a" variant="soft" dataTestId="off">a</Toggle>
          <Toggle value="a" variant="soft" selected dataTestId="on">a</Toggle>
          <Chip label="a" variant="soft" color="danger" dataTestId="chip" />
          <Text dataTestId="text">a</Text>
          <Text variant="caption" dataTestId="faint">a</Text>
        </Card>
      </ThemeProvider>,
    );
    const { grounds = [] } = seen.theme ?? {};
    expect(grounds.length).toBeGreaterThan(1);
    const pairs = ['off', 'on', 'chip'].map((id) => {
      const style = window.getComputedStyle(screen.getByTestId(id));
      return [style.color, style.backgroundColor] as const;
    });
    // What the ticket does not convert reads each role as the host typed it unless a stop moved nearer to it, and the rest as the page has it.
    for (const [key, value] of Object.entries(page.palette).filter(([, entry]) => typeof entry === 'object')) {
      const { hover: _hover, declared, ...rest } = value as { hover?: string; declared?: { to?: object } };
      const { to: _to, ...typed } = { ...rest, ...declared };
      const inside = (seen.theme?.palette as unknown as Record<string, { main?: string; light?: string; hover?: string } | undefined>)[key];
      const moved = (['main', 'light'] as const).filter((shade) => inside?.[shade] !== (typed as { main?: string; light?: string })[shade]);
      const stopMoved = grounds.some((ground, i) => ground !== seen.theme?.typedOn?.[i]);
      // An icon in `action.active`, and the washes under it, are held on a stop that moved, and are the page's on one that did not.
      if (key === 'action' && stopMoved) {
        const { action, text } = seen.theme?.palette ?? page.palette;
        for (const ground of grounds) expect(exactSeen(action.active, ground), 'action.active').toBeGreaterThanOrEqual(ui.contrast.text - near);
        for (const wash of [action.hover, action.selected, action.focus]) for (const ground of grounds) expect(exactSeen(text.primary, inkOn(wash, ground)), `text on ${wash}`).toBeGreaterThanOrEqual(ui.contrast.text - near);
      } else if (moved.length === 0 && !['grey', 'text'].includes(key)) expect(inside, key).toMatchObject(typed);
      // The page's two inks are calculated on the stops as soon as one of them moved.
      if (key === 'text') for (const shade of ['primary', 'secondary'] as const) {
        const ink = String(seen.theme?.palette.text[shade]);
        if (ink !== page.palette.text[shade]) for (const ground of grounds) expect(exactSeen(ink, ground), `text.${shade}`).toBeGreaterThanOrEqual(ui.contrast.text - near);
      }
      // `hover` is found again under the ink as typed, `light` is a paper as well and is held away from the page's text only, the middle grey as a mark: `surface-theme.native.test.ts` measures it.
      if (moved.includes('main')) for (const ground of grounds) expect(exactSeen(inside?.main ?? '', ground), `${key}.main`).toBeGreaterThanOrEqual(ui.contrast.text - near);
    }
    for (const ground of grounds) {
      for (const id of ['text', 'faint']) expect(exactSeen(window.getComputedStyle(screen.getByTestId(id)).color, ground), id).toBeGreaterThanOrEqual(ui.contrast.text - near);
      for (const [ink, fill] of pairs) expect(exactSeen(ink, inkOn(fill, ground)), `${ink} on ${fill}`).toBeGreaterThanOrEqual(ui.contrast.text - near);
    }
  });

  const ROLES = ['primary', 'secondary', 'success', 'warning', 'info', 'danger', 'neutral'] as const;
  it.each(Object.keys(THEMES).flatMap((name) => ROLES.map((color) => [name, color] as const)))('holds the words of a hovered Toggle that is off, on a gradient Card, %s, %s', (name, color) => {
    const ui = createUiTheme(THEMES[name]);
    const page = createTheme(muiThemeOptionsFrom(ui));
    const seen: { grounds?: readonly string[] } = {};
    const Probe = () => { seen.grounds = useTheme().grounds; return null; };
    const VARIANTS = ['default', 'outline', 'soft'] as const;
    render(
      <ThemeProvider theme={page}>
        <Card variant="gradient">
          <Probe />
          {VARIANTS.map((variant) => <Toggle key={variant} value="a" variant={variant} color={color} dataTestId={variant}>a</Toggle>)}
        </Card>
      </ThemeProvider>,
    );
    for (const variant of VARIANTS) {
      const off = screen.getByTestId(variant);
      const wash = written(off, ':hover', 'background-color');
      for (const ground of seen.grounds ?? []) {
        expect(exactSeen(window.getComputedStyle(off).color, inkOn(wash, ground)), `${variant}, ${wash} on ${ground}`).toBeGreaterThanOrEqual(ui.contrast.text - near);
      }
    }
  });

  it.each(Object.entries(THEMES))('%s: a neutral Chip, a count, a disabled tab, a Badge ring and an enclosed strip lose nothing on the stops', (_name, options) => {
    const ui = createUiTheme(options);
    const page = createTheme(muiThemeOptionsFrom(ui));
    const seen: { theme?: Theme } = {};
    const Probe = () => { seen.theme = useTheme(); return null; };
    const items = [{ id: 'a', label: 'open', content: null }, { id: 'b', label: 'closed', content: null, count: { value: 3 } }, { id: 'c', label: 'off', content: null, disabled: true }];
    render(
      <ThemeProvider theme={page}>
        <Card variant="gradient">
          <Probe />
          <Chip label="chip" color="neutral" dataTestId="chip" />
          <Badge content={4} dataTestId="badge"><i /></Badge>
          <Tabs closeTabLabel="x" items={items} value="a" onChange={() => undefined} />
          <div data-testid="enclosed"><Tabs closeTabLabel="x" variant="enclosed" items={items} value="a" onChange={() => undefined} /></div>
        </Card>
      </ThemeProvider>,
    );
    const { grounds = [], typedOn = [] } = seen.theme ?? {};
    expect(typedOn).toHaveLength(grounds.length);
    const style = (element: Element) => window.getComputedStyle(element);
    const { selected } = page.palette.action;
    const count = style(screen.getAllByText('3')[0] as Element);
    const ring = style(document.querySelector('.MuiBadge-badge') as Element).borderTopColor;
    const shut = style(within(screen.getByTestId('enclosed')).getByRole('tab', { name: /closed/ }));
    for (const [i, ground] of grounds.entries()) {
      const was = typedOn[i] ?? '';
      expect(exactSeen(inkOn(count.backgroundColor, ground), ground), `count on ${ground}`).toBeGreaterThanOrEqual(exactSeen(inkOn(selected, was), was) - 0.02);
      expect(exactSeen(count.color, inkOn(count.backgroundColor, ground))).toBeGreaterThanOrEqual(ui.contrast.text - near);
      for (const off of screen.getAllByRole('tab', { name: 'off' })) {
        expect(exactSeen(style(off).color, ground), `off on ${ground}`).toBeGreaterThanOrEqual(exactSeen(page.palette.text.disabled, was) - 0.02);
      }
      for (const line of [ring, shut.borderTopColor]) expect(exactSeen(line, ground), `${line} on ${ground}`).toBeGreaterThanOrEqual(ui.contrast.nonText - near);
      expect(exactSeen(shut.color, laid(shut.backgroundColor, ground))).toBeGreaterThanOrEqual(ui.contrast.text - near);
    }
  });

  it.each(Object.entries(THEMES))('%s: a neutral Chip, a neutral outline and a soft Toggle that is on lose nothing on the stops when hovered', (_name, options) => {
    const ui = createUiTheme(options);
    const page = createTheme(muiThemeOptionsFrom(ui));
    const seen: { theme?: Theme } = {};
    const Probe = () => { seen.theme = useTheme(); return null; };
    render(
      <ThemeProvider theme={page}>
        <Card variant="gradient">
          <Probe />
          {(['filled', 'soft'] as const).map((variant) => <Chip key={variant} label="chip" color="neutral" variant={variant} onClick={() => undefined} dataTestId={variant} />)}
          <Button variant="outline" color="neutral" dataTestId="outline">a</Button>
          <Toggle value="a" variant="soft" selected dataTestId="toggle">a</Toggle>
        </Card>
      </ThemeProvider>,
    );
    const { grounds = [], typedOn = [] } = seen.theme ?? {};
    const { action, text } = page.palette;
    const share = action.selectedOpacity + action.hoverOpacity;
    const was = { filled: alpha(action.selected, share), soft: alpha(action.selected, share), outline: alpha(text.primary, 0.08), toggle: alpha(text.primary, share) };
    for (const [id, typed] of Object.entries(was)) {
      const part = screen.getByTestId(id);
      const wash = written(part, '.Mui-selected:hover', 'background-color') || written(part, '.MuiChip-clickable:hover', 'background-color') || written(part, ':hover', 'background-color');
      const ink = written(part, ':hover', 'color') || window.getComputedStyle(part).color;
      for (const [i, ground] of grounds.entries()) {
        const before = typedOn[i] ?? '';
        expect(exactSeen(inkOn(wash, ground), ground), `${id}, ${wash} on ${ground}`).toBeGreaterThanOrEqual(Math.min(exactSeen(inkOn(typed, before), before) - 0.02, full(wash, ground)));
        expect(exactSeen(ink, inkOn(wash, ground)), `${id}, ${ink} on ${wash}`).toBeGreaterThanOrEqual(ui.contrast.text - near);
      }
    }
  });

  it.each(Object.entries(THEMES))("%s: a selected FleetMap row holds the name written in the Card's ink", (_name, options) => {
    const ui = createUiTheme(options);
    const { ink, rest } = cardGradient(ui, [ui.palette.primary, ui.palette.secondary], false);
    render(
      <ThemeProvider theme={createTheme(muiThemeOptionsFrom(ui))}>
        <Card variant="gradient">
          <FleetRoster units={FLEET} copy={FLEET_COPY} selectedId={FLEET[0]?.id} onSelect={() => undefined} laggingAfterSeconds={60} staleAfterSeconds={600} loading={false} testId="fleet" onKeyDown={() => undefined} />
        </Card>
      </ThemeProvider>,
    );
    const [on, off] = screen.getAllByRole('option') as [HTMLElement, HTMLElement];
    for (const wash of [written(on, '', 'background-color'), written(on, ':hover', 'background-color'), written(off, ':hover', 'background-color')]) {
      for (const stop of rest) expect(exactSeen(ink, inkOn(wash, stop)), `${wash} on ${stop}`).toBeGreaterThanOrEqual(ui.contrast.text - near);
    }
  });

  it.each(Object.entries(THEMES))('%s: a gradient Button turned off greys over its stops as typed', (_name, options) => {
    const ui = createUiTheme(options);
    render(
      <ThemeProvider theme={createTheme(muiThemeOptionsFrom(ui))}>
        <Card variant="gradient"><Button variant="gradient" disabled dataTestId="off">a</Button></Card>
      </ThemeProvider>,
    );
    const paper = ui.palette.background.paper;
    const typed = [ui.palette.primary, ui.palette.secondary].map((role) => inkOn(tintOf(role), paper));
    expect(written(screen.getByTestId('off'), '.Mui-disabled:not([aria-busy])', 'background')).toBe(`linear-gradient(135deg, ${typed[0]} 0%, ${typed[1]} 100%)`);
  });

  it('gives a plain Card and a dialog inside it the theme of the page', () => {
    const theme = createTheme(muiThemeOptionsFrom(createUiTheme()));
    const handed = new Map<string, readonly string[] | undefined>();
    const Probe = ({ at }: { at: string }) => { handed.set(at, useTheme().grounds); return null; };
    render(
      <ThemeProvider theme={theme}>
        <Card variant="gradient">
          <Probe at="gradient" />
          <Card><Probe at="card" /><Card variant="gradient"><Probe at="again" /></Card></Card>
          <Box bg="paper"><Probe at="paper" /></Box>
          <Panel title="p"><Probe at="panel" /></Panel>
          <RowButton aria-label="a" onClick={() => undefined} bg="paper"><Probe at="row" /></RowButton>
          <Box><Probe at="clear" /></Box>
          <Modal open onClose={() => undefined}><Probe at="modal" /></Modal>
        </Card>
      </ThemeProvider>,
    );
    expect(handed.get('gradient')?.length).toBeGreaterThan(0);
    expect(handed.get('again')).toEqual(handed.get('gradient'));
    expect(handed.get('clear')).toEqual(handed.get('gradient'));
    for (const at of ['card', 'modal', 'paper', 'panel', 'row']) expect(handed.get(at), at).toBeUndefined();
  });
});
