import type { CSSObject, Theme } from '@mui/material/styles/index.js';
import { plainButtonPress } from '../../form/Button/Button.styles';
import type { TabsBaseProps, TabsVariant } from './Tabs.base';
import { COMPACT_TAB, ENCLOSED_TAB, PILL_TAB, TAB_FOCUS_RING, TAB_INDICATOR, TAB_SIZES, UNDERLINE_TAB } from './Tabs.metrics';
import { indicatorPaint, selectedPill, stripLine, tabGround, tabInk, tabRule } from './Tabs.inks';
import { FIELD_BORDER_WIDTH } from '../../../tokens/field-height';
import { rem, rems } from '../../../tokens/relative';
import { roleGradient } from '../../../tokens/role-paint';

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
        background: roleGradient(90, indicatorPaint(theme).from, indicatorPaint(theme).to),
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
          backgroundColor: tabGround(theme, { variant: 'pills', selected: false }).hot,
          transform: `translateY(${rem(theme, -1)})`,
        },
        '&.Mui-selected': {
          backgroundColor: selectedPill(theme).fill,
          color: selectedPill(theme).ink,
          boxShadow: `0 ${rems(theme, PILL_TAB.shadow.y, PILL_TAB.shadow.blur)} ${selectedPill(theme).glow}`,
          '&:hover': { backgroundColor: selectedPill(theme).hover },
          ...plainButtonPress(theme, 'solid', { backgroundColor: selectedPill(theme).fill, color: selectedPill(theme).ink }),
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
        backgroundColor: indicatorPaint(theme).from,
        borderRadius: rem(theme, TAB_INDICATOR.underline.radius),
      },
      '& .MuiTab-root': {
        textTransform: 'none',
        fontWeight: UNDERLINE_TAB.fontWeight,
        padding: theme.spacing(UNDERLINE_TAB.py, UNDERLINE_TAB.px),
        minWidth: 'auto',
        '&.Mui-selected': {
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
        borderBottom: `1px solid ${stripLine(theme)}`,
      },
      '& .MuiTab-root': {
        border: `1px solid ${stripLine(theme)}`,
        borderBottom: 'none',
        borderRadius: `${theme.spacing(ENCLOSED_TAB.radius)} ${theme.spacing(ENCLOSED_TAB.radius)} 0 0`,
        margin: theme.spacing(0, ENCLOSED_TAB.mx),
        // Overlap the list's own hairline so the selected tab reads as open.
        marginBottom: `-${FIELD_BORDER_WIDTH}px`,
        backgroundColor: tabGround(theme, { variant: 'enclosed', selected: false }).rest,
        '&:hover': {
          backgroundColor: tabGround(theme, { variant: 'enclosed', selected: false }).hot,
        },
        '&.Mui-selected': {
          backgroundColor: theme.palette.background.paper,
          borderColor: stripLine(theme),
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
        borderRight: `1px solid ${tabRule(theme)}`,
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

/**
 * A tab under the keyboard and under a press (FUT-8234). MUI lays the label's own ink at 30% over the whole tab in both, which
 * takes a label held just over its number under it; so the focus is a ring inside the tab's edge and so is the press, each in
 * the label's ink, as on a quiet `Button`. The ring is the tab's own `:focus-visible`: MUI's class is on while the close button
 * in it has the focus too.
 *
 * An underlined tab has no room at its sides, and a ring would run through the first and the last letter of its word: it takes
 * a line over the word and one under it, and under a press the one below. Its clear outline is what forced colours paint.
 */
const focusStyles = (theme: Theme, variant?: string): CSSObject => {
  const width = rem(theme, TAB_FOCUS_RING);
  const ring = { outline: `${width} solid currentColor`, outlineOffset: rem(theme, -TAB_FOCUS_RING) };
  const lines = { outline: `${width} solid transparent`, boxShadow: `inset 0 ${width} 0 0 currentColor, inset 0 -${width} 0 0 currentColor` };
  return { '& .MuiTab-root:focus-visible': variant === 'underline' ? lines : ring };
};

/** The labels' inks. A disabled one keeps MUI's, but for the selected pill and the selected underlined tab, which name their own over it. */
const labelStyles = (theme: Theme, { customVariant: variant = 'default', textColor }: Pick<TabsRootLook, 'customVariant' | 'textColor'>): CSSObject => {
  const idle = tabInk(theme, { variant, selected: false }, textColor);
  const selected = tabInk(theme, { variant, selected: true }, textColor);
  // A press keeps what the pointer shows, so the close glyph and the count held for it stay right.
  const press = (selectedTab: boolean, { rest, hot }: { rest: string; hot: string }): CSSObject => {
    const ground = tabGround(theme, { variant, selected: selectedTab });
    return plainButtonPress(theme, 'outline', variant === 'default' ? { backgroundColor: ground.rest, color: rest } : { backgroundColor: ground.hot, color: hot }, variant === 'underline');
  };
  const over = variant === 'underline' ? '' : ':not(.Mui-disabled)';
  return {
    '& .MuiTab-root:not(.Mui-selected):not(.Mui-disabled)': { color: idle.rest, '&:hover': { color: variant === 'default' ? idle.rest : idle.hot }, ...press(false, idle) },
    ...(variant !== 'pills' && { [`& .MuiTab-root.Mui-selected${over}`]: { color: selected.rest, ...press(true, { rest: selected.rest, hot: selected.rest }) } }),
  };
};

interface TabsRootLook {
  customVariant?: TabsVariant;
  size?: string;
  showDividers?: boolean;
  density?: string;
  textColor?: TabsBaseProps['color'];
}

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
}: TabsRootLook & { theme: Theme }): CSSObject => ({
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
  ...labelStyles(theme, { customVariant, textColor }),
  ...focusStyles(theme, customVariant),
});
