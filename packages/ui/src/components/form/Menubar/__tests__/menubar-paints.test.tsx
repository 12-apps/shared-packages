/** The web `Menubar`'s grounds, lines, glow and item washes: each is the theme's, on the part that wears it (FUT-8241). */
import { useTheme } from '@mui/material/styles/index.js';

import { ITEMS } from './menubar.cases';
import { webShell } from '../../../../test-utils/__tests__/contrast-shell';
import { GROUND, type Inside, SHADOW, wearsItsPaints, type Worn } from '../../../../test-utils/__tests__/worn-paint';
import { shareOf } from '../../../../tokens/color';
import { glassOf } from '../../../../tokens/glass';
import { roleTyped } from '../../../../tokens/role-paint';
import type { UiTheme } from '../../../../tokens/theme';
import { Menubar, MenubarGroup } from '../Menubar';
import { webBarPaint, webGroupPaint } from '../Menubar.styles';
import type { MenubarProps } from '../Menubar.types';

type WebTheme = Parameters<typeof webBarPaint>[0];
type Flags = Parameters<typeof webBarPaint>[1];

/** MUI's app bar writes `background-image: none` of its own, which is no ground. */
const FLAT = ['background-color'] as const;
const BLEND = ['background'] as const;
const LINE = ['border-bottom', 'border-bottom-color'] as const;
const LOOKS = {
  paper: { variant: 'default', color: 'neutral', glow: true },
  filled: { variant: 'default', color: 'primary' },
  signal: { variant: 'default', color: 'warning', glow: true },
  blended: { variant: 'gradient', gradient: true, color: 'danger' },
  'plain gradient, asked see-through': { variant: 'gradient', color: 'primary', transparent: true },
  lined: { variant: 'bordered', color: 'neutral' },
  'lined warning': { variant: 'bordered', color: 'warning' },
  'lined, see-through': { variant: 'bordered', color: 'secondary', transparent: true },
  glass: { variant: 'glass', color: 'neutral', glass: true },
  'vertical glass': { variant: 'glass', color: 'neutral', glass: true, orientation: 'vertical' },
  'see-through': { variant: 'default', color: 'primary', transparent: true },
} satisfies Record<string, Partial<MenubarProps>>;
type Look = keyof typeof LOOKS;

const flagsOf = (look: Look): Flags => ({ glass: false, gradient: false, transparent: false, vertical: look === 'vertical glass', ...LOOKS[look] });
/** The bar's own paints, by the theme heard INSIDE it. */
const paint = (theme: UiTheme, look: Look) => webBarPaint(theme as unknown as WebTheme, flagsOf(look));
const paper = (theme: UiTheme): string => theme.palette.background.paper;
const glass = (layers: number) => (theme: UiTheme): string => glassOf({ color: paper(theme), share: 0.1, layers });

const on = (look: Look, part: string, worn: Omit<Worn, 'on' | 'inside' | 'part'>): Worn => ({ on: look, inside: `in ${look}`, part, ...worn });
const BAR = 'header';
const TOOLS = '[role="toolbar"]';
const HELP = '[data-testid="menubar-button-help"]';

wearsItsPaints(webShell, useTheme, {
  draws: (At: Inside) => ({
    ...Object.fromEntries(Object.entries(LOOKS).map(([look, props]) => [look, <Menubar key={look} ariaLabel={look} items={ITEMS} logo={<At as={`in ${look}`} />} {...props} />])),
    group: <MenubarGroup label="Group" items={[]} />,
  }),
  wears: {
    'the paper bar': on('paper', BAR, { by: FLAT, is: paper }),
    'the glow, the primary own for a bar with no colour': on('paper', BAR, { by: SHADOW, is: (theme) => roleTyped(theme.palette.primary, 0.4) }),
    'the glow of a signal': on('signal', BAR, { by: SHADOW, is: (theme) => roleTyped((theme as unknown as WebTheme).palette.warning, 0.4) }),
    'a bar in the primary': on('filled', BAR, { by: FLAT, is: (theme) => theme.palette.primary.main }),
    'a gradient bar': on('blended', BAR, { by: BLEND, is: (theme) => [...(paint(theme, 'blended').own ?? [])] }),
    'a gradient bar, painted whole though asked see-through': on('plain gradient, asked see-through', BAR, { by: BLEND, is: (theme) => theme.palette.primary.main }),
    'the line under a paper bar': on('lined', BAR, { by: LINE, is: (theme) => theme.palette.divider }),
    'the line under a signal': on('lined warning', BAR, { by: LINE, is: (theme) => paint(theme, 'lined warning').line }),
    'the line under a see-through bar': on('lined, see-through', BAR, { by: LINE, is: (theme) => paint(theme, 'lined, see-through').line, mark: true }),
    'the glass of the header': on('glass', BAR, { by: FLAT, is: glass(1) }),
    'the rest of the glass': on('glass', TOOLS, { by: GROUND, is: glass(2) }),
    'the line under the glass': on('glass', BAR, { by: LINE, is: (theme) => shareOf(theme.palette.divider, 0.1) }),
    'the glass of a vertical bar': on('vertical glass', TOOLS, { by: GROUND, is: glass(1) }),
    'an item under a pointer, on paper': on('paper', HELP, { by: GROUND, state: 'hover', is: (theme) => paint(theme, 'paper').wash }),
    'an item under a pointer, on the glass': on('glass', HELP, { by: GROUND, state: 'hover', is: (theme) => paint(theme, 'glass').wash }),
    'an item under a pointer, on what lies around': on('see-through', HELP, { by: GROUND, state: 'hover', is: (theme) => paint(theme, 'see-through').wash }),
    'an item under a pointer, on a gradient': on('blended', HELP, { by: GROUND, state: 'hover', is: (theme) => paint(theme, 'blended').wash }),
    'a group under a pointer': { on: 'group', part: 'button', by: GROUND, state: 'hover', is: (theme) => webGroupPaint(theme as unknown as WebTheme).wash },
  },
});
