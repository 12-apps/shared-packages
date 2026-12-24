/**
 * NO BRAND TEXT ON THE PAGE READS LOWER THAN BEFORE THE THEME DECLARED ITS
 * CONTRAST (FUT-8028), the web's half of `on-page.native.test.ts`.
 *
 * Read from the style functions each component paints with. An outlined chip and
 * a tab's label have none: MUI writes the role's `main` on the page, and the
 * chip's tints are `chipStyles`' and MUI's own (`hoverOpacity`).
 */
import { alpha, createTheme, type Theme } from '@mui/material/styles/index.js';
import { describe, expect, it } from 'vitest';

import { getSizeStyles } from '../../components/data-display/Badge/Badge.styles';
import { badgeVariantStyles } from '../../components/data-display/Badge/Badge.variants';
import { chipStyles } from '../../components/data-display/Chip/Chip.styles';
import { variantStyles } from '../../components/form/Button/Button.variants';
import { muiThemeOptionsFrom } from '../../provider/mui-bridge';
import type { UiTheme } from '../theme';
import { exactSeen } from './measure';
import { MODES, notLower, ROLES, SEEDS, themes, type Read } from './on-page';

type Role = (typeof ROLES)[number];
type Block = Record<string, unknown>;

/** A style value as this theme resolves it. */
const said = (value: unknown, theme: Theme): string => String(typeof value === 'function' ? value(theme) : (value ?? 'transparent'));
/** The block's label on its ground, at rest and hovered; a hover that states no colour keeps the resting one. */
const states = (style: Block, theme: Theme, hoverKey = '&:hover'): Read[] => {
  const hover = (style[hoverKey] ?? {}) as Block;
  const ink = said(style.color, theme);
  return [
    { ink, over: said(style.backgroundColor, theme) },
    { ink: hover.color ? said(hover.color, theme) : ink, over: said(hover.backgroundColor ?? style.backgroundColor, theme) },
  ];
};

const button = (variant: string) => (theme: Theme, role: Role) =>
  states(variantStyles(theme, variant, theme.palette[role], role) as Block, theme);
const badge = (variant: string) => (theme: Theme, role: Role) =>
  states(badgeVariantStyles(theme, theme.palette[role], getSizeStyles(theme, 'md'), variant) as Block, theme);
const softChip = (theme: Theme, role: Role) =>
  states(chipStyles({ variant: 'soft', color: role }) as Block, theme, '&.MuiChip-clickable:hover');
const outlinedChip = (theme: Theme, role: Role): Read[] => {
  const selected = chipStyles({ variant: 'outlined', color: role, selected: true }) as Block;
  const hovered = alpha(theme.palette[role].main, theme.palette.action.hoverOpacity);
  return ['transparent', hovered, said(selected.backgroundColor, theme)].map((over) => ({ ink: theme.palette[role].main, over }));
};
const mainOnPage = (theme: Theme, role: Role): Read[] => [{ ink: theme.palette[role].main, over: 'transparent' }];

/** A label on a tint of its own hue has no floor yet (FUT-7182): it is held to what it read before, whatever that was. */
const TINT = Infinity;

const PAINTERS: Array<[string, (theme: Theme, role: Role) => Read[], number | 'text']> = [
  ['a selected tab and any label in main', mainOnPage, TINT],
  ['outlined Chip', outlinedChip, TINT],
  ['soft Chip', softChip, 'text'],
  ['ghost Button', button('ghost'), 'text'],
  ['text Button', button('text'), 'text'],
  ['outline Button', button('outline'), 'text'],
  ['outline Badge', badge('outline'), 'text'],
  ['glass Badge', badge('glass'), TINT],
  ['secondary Badge', badge('secondary'), TINT],
];

const web = (theme: UiTheme): Theme => createTheme(muiThemeOptionsFrom(theme));

describe.each(PAINTERS)('%s, web', (_name, reads, floor) => {
  it.each(MODES)('reads no lower than before at 4.5 and at 7, %s', (mode) => {
    for (const seed of SEEDS) {
      for (const text of [4.5, 7]) {
        const { now, before } = themes(mode, seed, text);
        const read = (theme: UiTheme) => ROLES.flatMap((role) => reads(web(theme), role));
        notLower(now, read(now), read(before), floor === 'text' ? text : floor, `${seed ?? 'default'} at ${text}`);
      }
    }
  });
});

describe('the default secondary, which read 4.23 as text and 4.49 hovered', () => {
  it.each(MODES)('holds 4.5 as an outlined chip, a tab and an outlined badge, and under a hovered solid button, %s', (mode) => {
    const theme = web(themes(mode, undefined, 4.5).now);
    const page = theme.palette.background.default;
    for (const { ink } of [...mainOnPage(theme, 'secondary'), ...badge('outline')(theme, 'secondary')]) {
      expect(exactSeen(ink, page)).toBeGreaterThanOrEqual(4.5);
    }
    for (const { ink, over } of button('solid')(theme, 'secondary')) expect(exactSeen(ink, over)).toBeGreaterThanOrEqual(4.5);
  });
});
