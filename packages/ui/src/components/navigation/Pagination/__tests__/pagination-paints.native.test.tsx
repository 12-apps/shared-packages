/** The native `Pagination`: each line, ring, glow, ground and wash is the theme's, on the part that wears it (FUT-8234). */
import { nativeShell } from '../../../../test-utils/__tests__/contrast-shell.native';
import { BORDER, GROUND, SHADOW, wearsItsPaints, type Worn } from '../../../../test-utils/__tests__/worn-paint';
import { useUiTheme } from '../../../../provider/use-ui-theme.native';
import { roleHalo } from '../../../../tokens/role-paint';
import type { UiTheme } from '../../../../tokens/theme';
import type { PaginationVariant } from '../Pagination.base';
import { Pagination } from '../Pagination.native';
import { paginationPaint } from '../Pagination.paint';

const VARIANTS = ['default', 'rounded', 'dots', 'minimal'] as const;
const list = (variant: PaginationVariant, disabled = false): React.ReactElement => (
  <Pagination pageSizeLabel="Per page" page={2} count={3} onChange={() => undefined} variant={variant} disabled={disabled} dataTestId="list" />
);
const paint = (variant: PaginationVariant) => (theme: UiTheme) => paginationPaint(theme, variant, 'primary');
const CURRENT = '[data-testid="list-page-2"]';
const IDLE = '[data-testid="list-page-3"]';
/** How strong the glow of the current page is. */
const GLOW = 0.3;
/** MUI's own line round an outlined page. */
const QUIET = { light: 'rgba(0, 0, 0, 0.23)', dark: 'rgba(255, 255, 255, 0.23)' } as const;

/** The lines round a page and the current one, and each under a finger. */
const each = (variant: PaginationVariant): [string, Worn][] => [
  [`${variant}, a page's line`, { on: variant, part: IDLE, by: BORDER, is: ({ palette }) => QUIET[palette.mode] }],
  [`${variant}, the current page's line`, { on: variant, part: CURRENT, by: BORDER, is: (theme) => paint(variant)(theme).edge }],
  [`${variant}, a page under a finger`, { on: variant, part: IDLE, by: GROUND, state: 'active', is: (theme) => paint(variant)(theme).idle.wash }],
  [`${variant}, the current page under a finger`, { on: variant, part: CURRENT, by: GROUND, state: 'active', is: (theme) => (variant === 'minimal' ? paint(variant)(theme).idle.wash : paint(variant)(theme).current.hover) }],
];

wearsItsPaints(nativeShell, useUiTheme, {
  draws: () => ({ ...Object.fromEntries(VARIANTS.map((variant) => [variant, list(variant)])), off: list('default', true) }),
  wears: {
    ...Object.fromEntries(VARIANTS.flatMap(each)),
    "the current page's line, off": { on: 'off', part: CURRENT, by: BORDER, is: (theme) => theme.palette.action.disabledBackground },
    'the current page, off': { on: 'off', part: CURRENT, by: GROUND, is: (theme) => theme.palette.action.selected },
    "the current page's number, off": { on: 'off', part: `${CURRENT} *`, by: ['color'], is: (theme) => theme.palette.action.disabled },
    "the current page's glow": { on: 'default', part: CURRENT, by: SHADOW, is: (theme) => roleHalo(theme.palette.primary, GLOW) },
    "the current round page's glow": { on: 'rounded', part: CURRENT, by: SHADOW, is: (theme) => roleHalo(theme.palette.primary, GLOW) },
    'a dot': { on: 'dots', part: IDLE, by: GROUND, is: (theme) => paint('dots')(theme).idle.ground },
    'the current dot': { on: 'dots', part: CURRENT, by: GROUND, is: (theme) => paint('dots')(theme).current.fill, mark: true },
    'the line under the current word': { on: 'minimal', part: (drawn) => drawn?.querySelector(CURRENT)?.lastElementChild, by: GROUND, is: (theme) => paint('minimal')(theme).line, mark: true },
  },
});
