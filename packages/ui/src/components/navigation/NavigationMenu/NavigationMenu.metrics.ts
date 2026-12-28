import type { NavigationMenuBaseProps, NavigationMenuItemBase } from './NavigationMenu.base';

/** What both `NavigationMenu` renderers default to, decide with and measure by. Lengths are design px. */

type NavigationDefaultedKeys = 'variant' | 'size' | 'minimal' | 'collapsible' | 'showDividers';

export type ResolvedNavigationProps<P extends NavigationMenuBaseProps> = P &
  Required<Pick<NavigationMenuBaseProps, NavigationDefaultedKeys>>;

const NAVIGATION_DEFAULTS: Pick<NavigationMenuBaseProps, NavigationDefaultedKeys> = {
  variant: 'vertical',
  size: 'md',
  minimal: false,
  collapsible: false,
  showDividers: false };

// Strips explicitly-undefined props before the merge, so `prop={undefined}` still
// falls back to the default exactly as a destructuring default would. Applied as
// a merge rather than destructuring defaults, which would otherwise put five
// branches into the component's own complexity budget.
export const resolveNavigationProps = <P extends NavigationMenuBaseProps>(props: P): ResolvedNavigationProps<P> =>
  ({
    ...NAVIGATION_DEFAULTS,
    ...(Object.fromEntries(
      Object.entries(props).filter(([, value]) => value !== undefined),
    ) as Partial<P>) }) as ResolvedNavigationProps<P>;

// A numeric or empty-string zero is treated the way the package's own Badge
// treats a zero count by default (`Badge.helpers.ts`'s `showZero: false`):
// hidden. `badge && …` prints a bare "0" text node for `badge: 0`, because
// `0 && …` evaluates to the falsy `0` itself rather than `false`. A caller
// who wants a visible zero passes the string `'0'`, which is truthy here.
export const hasBadge = (badge: NavigationMenuItemBase['badge']): boolean =>
  badge !== undefined && badge !== null && badge !== '' && badge !== 0;

/** The vertical menu's width, open and collapsed to its icons. */
export const RAIL_WIDTH = { open: 280, collapsed: 80 } as const;

/** The narrowest a column of the `mega` grid gets while two still fit. */
export const MEGA_COLUMN_MIN = 280;

/** How many `mega` columns a device draws in `width`: the web's `repeat(auto-fit, minmax(280px, 1fr))`. */
export const megaColumns = (width: number | null, sections: number, gap: number): number =>
  width === null ? 1 : Math.max(1, Math.min(sections, Math.floor((width + gap) / (MEGA_COLUMN_MIN + gap))));
