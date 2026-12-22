import type { CSSObject, Theme } from '@mui/material/styles/index.js';
import { alpha } from '@mui/material/styles/index.js';
import { COMPACT_TAB, ENCLOSED_TAB, PILL_TAB, TAB_CLOSE, TAB_DIVIDER_ALPHA, TAB_INDICATOR, TAB_SIZES, UNDERLINE_TAB } from './Tabs.metrics';
import { themeHoverFill } from '../../../tokens/contrast';
import { FIELD_BORDER_WIDTH } from '../../../tokens/field-height';
import { tintOf } from '../../../tokens/hover-fill';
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

const compactVariantStyles = (theme: Theme, customVariant?: string): CSSObject => ({
    ...(customVariant === 'default' && {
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
        '&.Mui-selected': {
          backgroundColor: theme.palette.primary.main,
          color: theme.palette.primary.contrastText,
          boxShadow: `0 ${rems(theme, PILL_TAB.shadow.y, PILL_TAB.shadow.blur)} ${alpha(theme.palette.primary.main, PILL_TAB.shadow.opacity)}`,
          '&:hover': {
            backgroundColor: themeHoverFill(theme, theme.palette.primary),
          },
          // On the solid pill the page's grey and the error hue have no ground
          // of their own: the glyph takes the fill's ink, as `closeLook` does.
          [`& .${TAB_CLOSE_CLASS}`]: {
            color: theme.palette.primary.contrastText,
            '&:hover': {
              color: theme.palette.primary.contrastText,
              backgroundColor: alpha(theme.palette.primary.contrastText, TAB_CLOSE.hoverWash),
            },
          },
        },
      },
    }),

    // Underline variant (minimal underline indicator)
});

const boxedVariantStyles = (theme: Theme, customVariant?: string): CSSObject => ({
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
          color: theme.palette.primary.main,
        },
        '&.Mui-selected': {
          color: theme.palette.primary.main,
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
        borderBottom: `1px solid ${theme.palette.divider}`,
      },
      '& .MuiTab-root': {
        border: `1px solid ${theme.palette.divider}`,
        borderBottom: 'none',
        borderRadius: `${theme.spacing(ENCLOSED_TAB.radius)} ${theme.spacing(ENCLOSED_TAB.radius)} 0 0`,
        margin: theme.spacing(0, ENCLOSED_TAB.mx),
        // Overlap the list's own hairline so the selected tab reads as open.
        marginBottom: `-${FIELD_BORDER_WIDTH}px`,
        backgroundColor: alpha(theme.palette.action.hover, ENCLOSED_TAB.ground),
        '&:hover': {
          backgroundColor: alpha(theme.palette.action.hover, ENCLOSED_TAB.hoverGround),
        },
        '&.Mui-selected': {
          backgroundColor: theme.palette.background.paper,
          borderColor: theme.palette.divider,
          borderBottomColor: theme.palette.background.paper,
          zIndex: 1,
        },
      },
    }),
});

const variantStyles = (theme: Theme, customVariant?: string): CSSObject => ({
  ...compactVariantStyles(theme, customVariant),
  ...boxedVariantStyles(theme, customVariant),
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
}: {
  theme: Theme;
  customVariant?: string;
  size?: string;
  showDividers?: boolean;
  density?: string;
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
  ...variantStyles(theme, customVariant),
  ...dividerStyles(theme, customVariant, showDividers),
  ...densityStyles(theme, density),
});
