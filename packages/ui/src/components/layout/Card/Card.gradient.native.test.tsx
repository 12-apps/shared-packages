import { render } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { Card } from './Card.native';
import { cardSubtitleStyle } from './CardParts.native';
import { Box } from '../Box/Box.native';
import { BoxButton } from '../BoxButton/BoxButton.native';
import { Panel } from '../Panel/Panel.native';
import { RowButton } from '../RowButton/RowButton.native';
import { Screen } from '../Screen/Screen.native';
import { UiThemeContext } from '../../../provider/ui-theme-context';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { exactSeen } from '../../../tokens/__tests__/measure';
import { inkOn } from '../../../tokens/hold-contrast';
import { onGrounds } from '../../../tokens/palette-role';
import { createUiTheme, type UiTheme, type UiThemeOptions } from '../../../tokens/theme';
import { paintFor } from '../../form/Button/Button.native';
import { Modal } from '../../feedback/Modal/Modal.native';

const THEMES: Record<string, UiThemeOptions> = {
  light: {},
  dark: { mode: 'dark' },
  'light at 7': { contrast: { text: 7 } },
  'dark at 7': { mode: 'dark', contrast: { text: 7 } },
  'a see-through brand': { palette: { primary: 'rgba(21, 101, 192, 0.4)' } },
  'a pale brand': { palette: { primary: '#A7F3D0' } },
};
const near = 0.001;
/** `fill` over `ground`: a quiet button at rest paints nothing. */
const laid = (fill: string, ground: string): string => (fill === 'transparent' ? ground : inkOn(fill, ground));
/** The contrast of a see-through ink, as it is seen on `ground`. */
const shown = (ink: string, ground: string): number => exactSeen(laid(ink, ground), ground);

/** The theme each `at` reads, inside a gradient Card. */
function themesInside(theme: UiTheme): Record<string, UiTheme> {
  const seen: Record<string, UiTheme> = {};
  const Probe = ({ at }: { at: string }) => { seen[at] = useUiTheme(); return null; };
  render(
    <UiThemeContext.Provider value={theme}>
      <Card variant="gradient" interactive>
        <Probe at="gradient" />
        <Card><Probe at="card" /></Card>
        <Box bg="paper"><Probe at="paper" /></Box>
        <Box><Probe at="clear" /></Box>
        <Panel title="p"><Probe at="panel" /></Panel>
        <Screen bg="default"><Probe at="screen" /></Screen>
        <BoxButton bg="paper"><Probe at="boxButton" /></BoxButton>
        <BoxButton><Probe at="clearButton" /></BoxButton>
        <RowButton aria-label="a" onClick={() => undefined} bg="paper"><Probe at="row" /></RowButton>
        <RowButton aria-label="b" onClick={() => undefined}><Probe at="clearRow" /></RowButton>
        <Modal open onClose={() => undefined}><Probe at="modal" /></Modal>
      </Card>
    </UiThemeContext.Provider>,
  );
  return seen;
}

describe('native gradient Card (FUT-8028)', () => {
  it.each(Object.entries(THEMES))('%s: what it holds is calculated on what it paints', (_name, options) => {
    const page = createUiTheme(options);
    const { text, nonText } = page.contrast;
    const theme = onGrounds(themesInside(page).gradient ?? page);
    const grounds = theme.grounds ?? [];
    expect(grounds.length).toBeGreaterThan(0);
    for (const color of ['neutral', 'primary'] as const) {
      const { container, pressed, label } = paintFor(theme, 'solid', color, theme.palette[color], false);
      for (const fill of [container.backgroundColor, pressed.backgroundColor].map(String)) {
        expect(exactSeen(String(label.color), fill)).toBeGreaterThanOrEqual(text - near);
        for (const ground of grounds) expect(exactSeen(fill, ground), `${color} on ${ground}`).toBeGreaterThanOrEqual(nonText - near);
      }
    }
    for (const [variant, color] of [['outline', 'danger'], ['outline', 'neutral'], ['outline', 'primary'], ['ghost', 'primary'], ['text', 'success'], ['glass', 'primary']] as const) {
      const { container, pressed, label, pressedInk } = paintFor(theme, variant, color, theme.palette[color], false);
      for (const ground of grounds) {
        expect(exactSeen(String(label.color), laid(String(container.backgroundColor), ground))).toBeGreaterThanOrEqual(text - near);
        expect(exactSeen(String(pressedInk ?? label.color), laid(String(pressed.backgroundColor), ground))).toBeGreaterThanOrEqual(text - near);
        if (variant !== 'outline') continue;
        expect(exactSeen(String(container.borderColor), ground), `${color} line`).toBeGreaterThanOrEqual(nonText - near);
        expect(exactSeen(String(pressed.borderColor ?? container.borderColor), laid(String(pressed.backgroundColor), ground)), `${color} line pressed`).toBeGreaterThanOrEqual(nonText - near);
      }
    }
  });

  it.each(Object.entries(THEMES))('%s: a child that reads only the palette gets the roles as typed, or calculated where a stop that moved would cost them', (_name, options) => {
    const page = createUiTheme(options);
    const theme = themesInside(page).gradient;
    const inside = theme?.palette as unknown as Record<string, { main?: string; light?: string; hover?: string } | undefined>;
    for (const [key, value] of Object.entries(page.palette).filter(([, entry]) => typeof entry === 'object')) {
      const { hover: _hover, declared, ...rest } = value as { hover?: string; declared?: { to?: object } };
      const { to: _to, ...typed } = { ...rest, ...declared };
      const moved = (['main', 'light'] as const).filter((shade) => inside[key]?.[shade] !== (typed as { main?: string; light?: string })[shade]);
      const faint = ['disabled', 'hover', 'selected', 'focus', 'disabledBackground'] as const;
      const stopMoved = (theme?.grounds ?? []).some((ground, at) => ground !== (theme?.typedOn?.[at] ?? ground));
      // Only a stop that moved may move an action: on the typed stops every one of them is exactly the page's.
      const untouched = Object.fromEntries(Object.entries(typed).filter(([slot]) => !stopMoved || ![...faint, 'active'].some((name) => name === slot)));
      if (moved.length === 0 && !['grey', 'text'].includes(key)) expect(inside[key], key).toMatchObject(key === 'action' ? untouched : typed);
      // The actions' disabled ink and their washes follow a stop that moved, at rest or hovered: they show there as well as the typed ones did on the typed stop.
      if (key === 'action') for (const [at, ground] of (theme?.grounds ?? []).entries()) {
        const then = theme?.typedOn?.[at] ?? ground;
        for (const slot of faint) expect(shown(theme?.palette.action[slot] ?? '', ground), `action.${slot} on ${ground}`).toBeGreaterThanOrEqual(shown(page.palette.action[slot], then) - 0.02);
      }
      if (key === 'action' && theme?.palette.action.active !== page.palette.action.active) for (const ground of theme?.grounds ?? []) expect(exactSeen(theme?.palette.action.active ?? '', ground), `action.active on ${ground}`).toBeGreaterThanOrEqual(page.contrast.text - near);
      // The page's two inks are calculated on the stops as soon as one of them moved.
      if (key === 'text') for (const shade of ['primary', 'secondary'] as const) {
        const ink = String(theme?.palette.text[shade]);
        if (!stopMoved) expect(ink, `text.${shade}`).toBe(page.palette.text[shade]);
        if (ink !== page.palette.text[shade]) for (const ground of theme?.grounds ?? []) expect(exactSeen(ink, ground), `text.${shade}`).toBeGreaterThanOrEqual(page.contrast.text - near);
      }
      // `hover` is found again under the ink as typed, `light` is a paper as well and is held away from the page's text only, the middle grey as a mark: `surface-theme.native.test.ts` measures it.
      if (moved.includes('main')) for (const ground of theme?.grounds ?? []) expect(exactSeen(inside[key]?.main ?? '', ground), `${key}.main`).toBeGreaterThanOrEqual(page.contrast.text - near);
    }
  });

  it.each(Object.entries(THEMES))("%s: the header's subtitle reads on the stops", (_name, options) => {
    const page = createUiTheme(options);
    const inside = themesInside(page).gradient ?? page;
    for (const ground of inside.grounds ?? []) expect(exactSeen(String(cardSubtitleStyle(inside, false).color), ground)).toBeGreaterThanOrEqual(page.contrast.text - near);
    expect(cardSubtitleStyle(page, false).color).toBe(page.palette.text.secondary);
  });

  it('gives what paints its own paper the theme of the page, and what paints none the stops', () => {
    const page = createUiTheme();
    const seen = themesInside(page);
    for (const at of ['card', 'modal', 'paper', 'panel', 'screen', 'boxButton', 'row']) expect(seen[at], at).toEqual(page);
    for (const at of ['clear', 'clearButton', 'clearRow']) expect(seen[at]?.grounds, at).toEqual(seen.gradient?.grounds);
  });
});
