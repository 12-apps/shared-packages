/** The native `Menubar`'s grounds, lines, glow, rings and item washes: each is the theme's, on the part that wears it (FUT-8241). */
import { ITEMS } from './menubar.cases';
import { useUiTheme } from '../../../../provider/use-ui-theme.native';
import { nativeShell } from '../../../../test-utils/__tests__/contrast-shell.native';
import { GROUND, type Inside, OUTLINE, SHADOW, wearsItsPaints, type Worn } from '../../../../test-utils/__tests__/worn-paint';
import { shareOf } from '../../../../tokens/color';
import { glassOf } from '../../../../tokens/glass';
import { roleTyped } from '../../../../tokens/role-paint';
import type { UiTheme } from '../../../../tokens/theme';
import { barLook, groupLook } from '../Menubar.look.native';
import { Menubar, MenubarGroup } from '../Menubar.native';
import type { MenubarProps } from '../Menubar.types.native';

const LINE = ['border-bottom-color'] as const;
const LOOKS = {
  paper: { color: 'neutral', glow: true },
  filled: { color: 'primary' },
  signal: { color: 'warning', glow: true },
  blended: { variant: 'gradient', gradient: true, color: 'danger' },
  'plain gradient, asked see-through': { variant: 'gradient', color: 'primary', transparent: true },
  lined: { variant: 'bordered', color: 'neutral' },
  'lined warning': { variant: 'bordered', color: 'warning' },
  'lined, see-through': { variant: 'bordered', color: 'secondary', transparent: true },
  glass: { variant: 'glass', color: 'neutral', glass: true },
  'see-through': { color: 'primary', transparent: true },
} satisfies Record<string, Partial<MenubarProps>>;
type Look = keyof typeof LOOKS;

/** The bar's own paints, by the theme heard INSIDE it. */
const look = (theme: UiTheme, name: Look) => barLook(theme, { ariaLabel: name, items: ITEMS, ...LOOKS[name] });
const lineOf = (name: Look) => (theme: UiTheme): string => String(look(theme, name).bar.borderBottomColor);
const on = (name: Look, part: string, worn: Omit<Worn, 'on' | 'inside' | 'part'>): Worn => ({ on: name, inside: `in ${name}`, part: `[data-testid="bar-${name}"]${part}`, ...worn });
const HELP = ' [role="button"]:last-of-type';
const ringed = { by: OUTLINE, state: 'focus-visible', mark: true } as const;

wearsItsPaints(nativeShell, useUiTheme, {
  draws: (At: Inside) => ({
    ...Object.fromEntries(Object.entries(LOOKS).map(([name, props]) => [name, <Menubar key={name} data-testid={`bar-${name}`} ariaLabel={name} items={ITEMS} logo={<At as={`in ${name}`} />} {...props} />])),
    group: <MenubarGroup label="Group" items={[]} />,
  }),
  wears: {
    'the paper bar': on('paper', '', { by: GROUND, is: (theme) => theme.palette.background.paper }),
    'the glow, the primary own for a bar with no colour': on('paper', '', { by: SHADOW, is: (theme) => roleTyped(theme.palette.primary, 0.4) }),
    'the glow of a signal': on('signal', '', { by: SHADOW, is: (theme) => roleTyped(theme.palette.warning, 0.4) }),
    'a bar in the primary': on('filled', '', { by: GROUND, is: (theme) => theme.palette.primary.main }),
    'a gradient bar, in its first stop': on('blended', '', { by: GROUND, is: (theme) => look(theme, 'blended').own?.[0] ?? [] }),
    'a gradient bar, painted whole though asked see-through': on('plain gradient, asked see-through', '', { by: GROUND, is: (theme) => theme.palette.primary.main }),
    'the line under a paper bar': on('lined', '', { by: LINE, is: (theme) => theme.palette.divider }),
    'the line under a signal': on('lined warning', '', { by: LINE, is: lineOf('lined warning') }),
    'the line under a see-through bar': on('lined, see-through', '', { by: LINE, is: lineOf('lined, see-through'), mark: true }),
    'the glass': on('glass', '', { by: GROUND, is: (theme) => glassOf({ color: theme.palette.background.paper, share: 0.1 }) }),
    'the line under the glass': on('glass', '', { by: LINE, is: (theme) => shareOf(theme.palette.divider, 0.1) }),
    'an item under a finger, on paper': on('paper', HELP, { by: GROUND, state: 'active', is: (theme) => shareOf(theme.palette.text.primary, 0.08) }),
    'an item under a finger, on the glass': on('glass', HELP, { by: GROUND, state: 'active', is: (theme) => look(theme, 'glass').wash }),
    'an item under a finger, on what lies around': on('see-through', HELP, { by: GROUND, state: 'active', is: (theme) => look(theme, 'see-through').wash }),
    "an item's ring, on paper": on('paper', HELP, { ...ringed, is: (theme) => look(theme, 'paper').ink }),
    "an item's ring, on a signal": on('signal', HELP, { ...ringed, is: (theme) => look(theme, 'signal').ink }),
    "an item's ring, on what lies around": on('see-through', HELP, { ...ringed, is: (theme) => look(theme, 'see-through').ink }),
    'a group under a finger': { on: 'group', part: '[role="button"]', by: GROUND, state: 'active', is: (theme) => groupLook(theme).wash },
    "a group's ring": { on: 'group', part: '[role="button"]', ...ringed, is: (theme) => groupLook(theme).ink },
  },
});
