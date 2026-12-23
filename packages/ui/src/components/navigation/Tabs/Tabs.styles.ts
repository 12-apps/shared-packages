import type { CSSObject, Theme } from '@mui/material/styles/index.js';
import { alpha } from '@mui/material/styles/index.js';
import { COMPACT_TAB, DISABLED_STRIP_OPACITY, ENCLOSED_TAB, PILL_TAB, TAB_CLOSE, TAB_DIVIDER_ALPHA, TAB_INDICATOR, TAB_SIZES, UNDERLINE_TAB } from './Tabs.metrics';
import { FIELD_BORDER_WIDTH } from '../../../tokens/field-height';
import { themeContrast } from '../../../tokens/contrast';
import { tintOf } from '../../../tokens/declared-role';
import { edgeOnSurfaces, inkOn } from '../../../tokens/hold-contrast';
import { absoluteInk } from '../../../tokens/ink';
import { pageAround } from '../../../tokens/page-around';
import { roleInk, solidRole } from '../../../tokens/palette-role';
import { rem, rems } from '../../../tokens/relative';

/** The close affordance's class, so the strip can ink it for the ground of its variant. */
export const TAB_CLOSE_CLASS = 'UiTabs-close';

const sizeStyles = (theme: Theme, size?: string): CSSObject => ({
    ...(size === 'sm' && {
      minHeight: rem(theme, TAB_SIZES.sm.minHeight),
      '& .MuiTab-root': {
        fontSize: rem(theme, TAB_SIZES.sm.fontSize),
        minHeight: rem(theme, TAB_SIZES.sm.minHeight),
        padding: theme.spacing(TAB_SIZES.sm.py, TAB_SIZES.sm.px),
      },
    }),

    ...(size === 'lg' && {
      minHeight: rem(theme, TAB_SIZES.lg.minHeight),
      '& .MuiTab-root': {
        fontSize: rem(theme, TAB_SIZES.lg.fontSize),
        minHeight: rem(theme, TAB_SIZES.lg.minHeight),
        padding: theme.spacing(TAB_SIZES.lg.py, TAB_SIZES.lg.px),
      },
    }),

});

/** The selected pill: a solid fill, its hover, and the ink of the label and the close glyph. */
const selectedPill = (theme: Theme): CSSObject => {
  const { main, contrastText: ink, hover } = solidRole(theme, theme.palette.primary);
  return {
    backgroundColor: main,
    color: ink,
    boxShadow: `0 ${rems(theme, PILL_TAB.shadow.y, PILL_TAB.shadow.blur)} ${alpha(main, PILL_TAB.shadow.opacity)}`,
    '&:hover': { backgroundColor: hover },
    // On the solid pill the page's grey and the error hue have no ground
    // of their own: the glyph takes the fill's ink, as `closeLook` does.
    [`& .${TAB_CLOSE_CLASS}`]: {
      color: ink,
      '&:hover': { color: ink, backgroundColor: alpha(ink, TAB_CLOSE.hoverWash) },
    },
  };
};

const tabRole = (theme: Theme, color?: string) => theme.palette[color === 'secondary' ? 'secondary' : 'primary'];

const compactVariantStyles = (theme: Theme, customVariant?: string, color?: string): CSSObject => ({
    ...(customVariant === 'default' && {
      // MUI writes the selected label in the role as a fill; on a gradient Card that is not yet text.
      ...(theme.heldOn && { '& .MuiTab-root.Mui-selected:not(.Mui-disabled)': { color: roleInk(theme, tabRole(theme, color)) } }),
      '& .MuiTabs-indicator': {
        height: rem(theme, TAB_INDICATOR.default.height),
        borderRadius: rems(theme, TAB_INDICATOR.default.radius, TAB_INDICATOR.default.radius, 0, 0),
        background: `linear-gradient(90deg, ${theme.palette.primary.main}, ${theme.palette.primary.dark})`,
      },
    }),

    // Pills variant (rounded tabs)
    ...(customVariant === 'pills' && {
      '& .MuiTabs-indicator': {
        display: 'none',
      },
      '& .MuiTab-root': {
        borderRadius: theme.spacing(PILL_TAB.radius),
        margin: theme.spacing(0, PILL_TAB.mx),
        minWidth: 'auto',
        transition: 'all 0.3s ease',
        '&:hover': {
          backgroundColor: alpha(tintOf(theme.palette.primary), PILL_TAB.hoverWash),
          transform: `translateY(${rem(theme, -1)})`,
        },
        '&.Mui-selected': selectedPill(theme),
      },
    }),

    // Underline variant (minimal underline indicator)
});

/** The open enclosed tab is a paper of its own: on grounds that are not the page it is drawn, and read, as on the page. */
const openTab = (theme: Theme, color?: string): CSSObject => {
  const page = pageAround(theme);
  const { palette } = page ?? theme;
  return {
    backgroundColor: palette.background.paper,
    borderColor: enclosedLine(theme),
    borderBottomColor: palette.background.paper,
    ...(page && {
      color: tabRole(page, color).main,
      '&.Mui-disabled': { color: palette.text.disabled },
      [`& .${TAB_CLOSE_CLASS}`]: { color: palette.action.active },
    }),
  };
};

/** An enclosed strip's line: the divider, held at `nonText` on grounds that are not the page, where it is all that bounds a tab. */
const enclosedLine = (theme: Theme): string =>
  theme.heldOn ? edgeOnSurfaces(inkOn(theme.palette.divider, theme.palette.background.paper), theme.heldOn, absoluteInk(theme), themeContrast(theme).nonText) : theme.palette.divider;

/**
 * A closed enclosed tab. On the page it is a grey of its own. On a gradient Card that grey took the label under its
 * number, so the tab lets the Card through: its line bounds it, and a hover darkens the words.
 */
const closedTab = (theme: Theme): CSSObject =>
  theme.heldOn
    ? { '&:hover': { color: theme.palette.text.primary } }
    : {
        backgroundColor: alpha(theme.palette.action.hover, ENCLOSED_TAB.ground),
        '&:hover': { backgroundColor: alpha(theme.palette.action.hover, ENCLOSED_TAB.hoverGround) },
      };

const boxedVariantStyles = (theme: Theme, customVariant?: string, color?: string): CSSObject => ({
    ...(customVariant === 'underline' && {
      '& .MuiTabs-flexContainer': {
        gap: theme.spacing(UNDERLINE_TAB.gap),
      },
      '& .MuiTabs-indicator': {
        height: rem(theme, TAB_INDICATOR.underline.height),
        backgroundColor: theme.palette.primary.main,
        borderRadius: rem(theme, TAB_INDICATOR.underline.radius),
      },
      '& .MuiTab-root': {
        textTransform: 'none',
        fontWeight: UNDERLINE_TAB.fontWeight,
        padding: theme.spacing(UNDERLINE_TAB.py, UNDERLINE_TAB.px),
        minWidth: 'auto',
        '&:hover': {
          color: roleInk(theme, theme.palette.primary),
        },
        '&.Mui-selected': {
          color: roleInk(theme, theme.palette.primary),
          fontWeight: UNDERLINE_TAB.selectedWeight,
        },
      },
    }),

    // Enclosed variant (bordered tabs)
    ...(customVariant === 'enclosed' && {
      '& .MuiTabs-indicator': {
        display: 'none',
      },
      '& .MuiTabs-flexContainer': {
        borderBottom: `1px solid ${enclosedLine(theme)}`,
      },
      '& .MuiTab-root': {
        border: `1px solid ${enclosedLine(theme)}`,
        borderBottom: 'none',
        borderRadius: `${theme.spacing(ENCLOSED_TAB.radius)} ${theme.spacing(ENCLOSED_TAB.radius)} 0 0`,
        margin: theme.spacing(0, ENCLOSED_TAB.mx),
        // Overlap the list's own hairline so the selected tab reads as open.
        marginBottom: `-${FIELD_BORDER_WIDTH}px`,
        ...closedTab(theme),
        '&.Mui-selected': {
          ...openTab(theme, color),
          zIndex: 1,
        },
      },
    }),
});

const variantStyles = (theme: Theme, customVariant?: string, color?: string): CSSObject => ({
  ...compactVariantStyles(theme, customVariant, color),
  ...boxedVariantStyles(theme, customVariant, color),
});

// Vertical rules between tabs, for the variants that do not already have edges.
const dividerStyles = (
  theme: Theme,
  customVariant?: string,
  showDividers?: boolean,
): CSSObject => ({
  ...(showDividers &&
    customVariant !== 'enclosed' &&
    customVariant !== 'pills' && {
      '& .MuiTab-root:not(:last-child)': {
        borderRight: `1px solid ${alpha(theme.palette.divider, TAB_DIVIDER_ALPHA)}`,
      },
    }),
});

// The compact strip (`TabsBaseProps.density`). The doubled class is the point:
// the blocks below are spread into one object, so a second `& .MuiTab-root` key
// would REPLACE the variant's look instead of adding to it, and its weight wins
// over the size's floor and the variant's own vertical padding.
const densityStyles = (theme: Theme, density?: string): CSSObject => ({
  ...(density === 'compact' && {
    minHeight: 0,
    '& .MuiTab-root.MuiTab-root': {
      minHeight: rem(theme, COMPACT_TAB.minHeight),
      paddingTop: theme.spacing(COMPACT_TAB.py),
      paddingBottom: theme.spacing(COMPACT_TAB.py),
    },
  }),
});

// The root Tabs styling, kept out of Tabs.tsx so the styled() call stays small.
// Spread into a fresh literal at the call site: handing styled() a named-type
// value makes TypeScript demand a `variants` key (CSSObjectWithVariants).
export const tabsRootStyles = ({
  theme,
  customVariant,
  size,
  showDividers,
  density,
  textColor,
}: {
  theme: Theme;
  customVariant?: string;
  size?: string;
  showDividers?: boolean;
  density?: string;
  textColor?: string;
}): CSSObject => ({
    position: 'relative',

    // Collapse disabled scroll buttons (e.g. the left button at the start of a
    // scrollable row) so they don't reserve empty space before the first tab.
    '& .MuiTabs-scrollButtons.Mui-disabled': {
      width: 0,
      minWidth: 0,
      overflow: 'hidden',
    },

    // Size variants
  ...sizeStyles(theme, size),
  ...variantStyles(theme, customVariant, textColor),
  ...dividerStyles(theme, customVariant, showDividers),
  ...densityStyles(theme, density),
});

/** What the strip's own props add: its width, the pinned list, the indicator's colour, the disabled strip. */
export const buildTabsSx = ({
  fullWidth,
  sticky,
  stickyOffset,
  indicatorColor,
  disabled }: {
  fullWidth?: boolean;
  sticky?: boolean;
  /** The pinned list's `top`, already through the theme (the prop is design px). */
  stickyOffset: (theme: Theme) => string;
  indicatorColor?: string;
  disabled?: boolean;
}) => ({
  ...(fullWidth && { width: '100%' }),
  // Pin the tab list while panels scroll beneath it. Opaque background + bottom
  // divider so scrolled content does not show through.
  ...(sticky && {
    position: 'sticky',
    top: stickyOffset,
    zIndex: 2,
    backgroundColor: 'background.default',
    borderBottom: 1,
    borderColor: 'divider' }),
  ...(indicatorColor && {
    '& .MuiTabs-indicator': { backgroundColor: indicatorColor } }),
  ...(disabled && { opacity: DISABLED_STRIP_OPACITY, pointerEvents: 'none' }) });
