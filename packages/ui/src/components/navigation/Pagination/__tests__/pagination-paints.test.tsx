/** The web `Pagination`: each line, ring, glow, ground and wash is the theme's, on the part that wears it (FUT-8234). */
import { useTheme } from '@mui/material/styles/index.js';

import { webShell } from '../../../../test-utils/__tests__/contrast-shell';
import { BORDER, GROUND, OUTLINE, SHADOW, wearsItsPaints, type Worn } from '../../../../test-utils/__tests__/worn-paint';
import { roleHalo } from '../../../../tokens/role-paint';
import type { UiTheme } from '../../../../tokens/theme';
import { Pagination } from '../Pagination';
import type { PaginationVariant } from '../Pagination.base';
import { paginationPaint } from '../Pagination.paint';

const VARIANTS = ['default', 'rounded', 'dots', 'minimal'] as const;
const list = (variant: PaginationVariant, disabled = false): React.ReactElement => (
  <Pagination pageSizeLabel="Per page" page={2} count={3} onChange={() => undefined} variant={variant} disabled={disabled} dataTestId="list" />
);
const paint = (variant: PaginationVariant) => (theme: UiTheme) => paginationPaint(theme, variant, 'primary');
const CURRENT = '[data-testid="list-page-2"]';
const IDLE = '[data-testid="list-page-3"]';
const FILLED = ['default', 'rounded'] as const;
/** What the ring under the keyboard lies in. */
const HALO = (theme: UiTheme): string => theme.palette.background.paper;
/** How strong the glow of the current page is, and the one under a hovered page. */
const GLOW = 0.3;
const HOVERED = { default: 0.15, rounded: 0.2 } as const;

/** What a pointer lays on a page and on the current one. */
const washed = (variant: PaginationVariant): [string, Worn][] => [
  [`${variant}, a page under a pointer`, { on: variant, part: IDLE, by: GROUND, state: 'hover', is: (theme) => paint(variant)(theme).idle.wash }],
  ...(variant === 'minimal' ? [] : [[`${variant}, the current page under a pointer`, { on: variant, part: CURRENT, by: GROUND, state: 'hover', is: (theme) => paint(variant)(theme).current.hover }] satisfies [string, Worn]]),
];
/** The line round the current page, and the glows under a page that stands out. */
const lifted = (variant: (typeof FILLED)[number]): [string, Worn][] => [
  [`${variant}, the current page's line`, { on: variant, part: CURRENT, by: BORDER, is: (theme) => paint(variant)(theme).edge }],
  [`${variant}, the current page's glow`, { on: variant, part: CURRENT, by: SHADOW, is: (theme) => roleHalo(theme.palette.primary, GLOW) }],
  [`${variant}, the glow under a pointer`, { on: variant, part: IDLE, by: SHADOW, state: 'hover', is: (theme) => roleHalo(theme.palette.primary, HOVERED[variant]) }],
];

wearsItsPaints(webShell, useTheme, {
  draws: () => ({ ...Object.fromEntries(VARIANTS.map((variant) => [variant, list(variant)])), off: list('default', true) }),
  wears: {
    ...Object.fromEntries(VARIANTS.flatMap(washed)),
    ...Object.fromEntries(FILLED.flatMap(lifted)),
    ...Object.fromEntries(VARIANTS.map((variant) => [`${variant}, the current page's ring under the keyboard`, { on: variant, part: CURRENT, by: OUTLINE, state: 'focus-visible', is: (theme) => theme.palette.text.primary, mark: HALO }] satisfies [string, Worn])),
    "the current page's line, off": { on: 'off', part: CURRENT, by: BORDER, is: (theme) => theme.palette.action.disabledBackground },
    'a dot': { on: 'dots', part: IDLE, by: GROUND, is: (theme) => paint('dots')(theme).idle.ground },
    'the current dot': { on: 'dots', part: CURRENT, by: GROUND, is: (theme) => paint('dots')(theme).current.fill, mark: true },
    'the line under the current word': { on: 'minimal', part: CURRENT, pseudo: 'after', by: GROUND, is: (theme) => paint('minimal')(theme).line, mark: true },
  },
});
