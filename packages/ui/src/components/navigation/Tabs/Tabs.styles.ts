import type { CSSObject, Theme } from '@mui/material/styles/index.js';
import { pressMarkStyles } from '../../form/Button/Button.ripple';
import type { TabsBaseProps, TabsVariant } from './Tabs.base';
import { COMPACT_TAB, COUNT_PILL, ENCLOSED_TAB, PILL_TAB, TAB_CLOSE, TAB_FOCUS_RING, TAB_INDICATOR, TAB_SIZES, UNDERLINE_TAB } from './Tabs.metrics';
import { closeLook, closeRing, countOnTab, indicatorPaint, isSolid, selectedPill, stripLine, tabGround, tabInk, type TabPlace, tabRule, type TabUnder } from './Tabs.inks';
import type { TabCount, TabsProps } from './Tabs.types';
import { withWord } from '../quiet-and-lit';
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
          color: tabInk(theme, { variant: 'underline', selected: true }).rest,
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

/** One tab, as its own sheet reads it. */
interface TabLook extends TabPlace {
  /** The tab is disabled: it keeps MUI's ink, but for the selected pill and the selected underlined tab. */
  off?: boolean;
  textColor?: TabsBaseProps['color'];
}

/**
 * The label's ink, on the tab's OWN class and at the weight MUI's rule has there (FUT-8234): what a screen writes round a strip for
 * `.MuiTab-root` paints the label at rest, under a pointer and under a press, as it did while MUI's rule painted it. `:where()`
 * weighs nothing, and this sheet comes after MUI's. The underlined tab's hover has the weight of a hover: it changes the colour.
 */
const labelInk = (theme: Theme, { variant, selected, off, textColor }: TabLook): CSSObject => {
  if (off || (selected && (variant === 'pills' || variant === 'underline'))) return {};
  const { rest, hot } = tabInk(theme, { variant, selected }, textColor);
  if (selected) return { '&.Mui-selected': { color: rest } };
  if (variant === 'default') return { color: rest };
  return { color: rest, [variant === 'underline' ? '&:hover' : '&:where(:hover)']: { color: hot } };
};

/**
 * A tab's label, and the tab under the keyboard and under a press. MUI lays the label's own ink at 30% over the whole tab in both,
 * which takes a label held just over its number under it; so the focus is a ring inside the tab's edge and so is the press, each in
 * the label's ink, as on a quiet `Button`. The ring is the tab's own `:focus-visible`: MUI's class is on while the close button
 * in it has the focus too.
 *
 * An underlined tab has no room at its sides, and a ring would run through the first and the last letter of its word: it takes
 * a line over the word and one under it, and under a press the one below. Its clear outline is what forced colours paint.
 */
export const tabStyles = (theme: Theme, look: TabLook): CSSObject => {
  const { variant } = look;
  const width = rem(theme, TAB_FOCUS_RING);
  const ring = { outline: `${width} solid currentColor`, outlineOffset: rem(theme, -TAB_FOCUS_RING) };
  const lines = { outline: `${width} solid transparent`, boxShadow: `inset 0 ${width} 0 0 currentColor, inset 0 -${width} 0 0 currentColor` };
  return {
    ...labelInk(theme, look),
    // The selected pill's too: a screen may write its ground and ink, and a wash chosen for the library's own fill would dim that ink.
    ...pressMarkStyles(theme, variant === 'underline'),
    '&:where(:focus-visible)': variant === 'underline' ? lines : ring,
  };
};

interface TabsRootLook {
  customVariant?: TabsVariant;
  size?: string;
  showDividers?: boolean;
  density?: string;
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
});

/** The tab a part lies on at rest, and under a pointer, which lays nothing on a plain one. */
const atRest = (place: TabPlace): TabUnder => ({ ...place, hot: false });
const atHover = (place: TabPlace): TabUnder => ({ ...place, hot: place.variant !== 'default' });
/** Under `:where()`, which weighs nothing (with no `*` the style engine joins it to the part itself): a part's ink in a hovered tab is as easy to set as its ink at rest. */
const TAB_HOVER = '*:where(.MuiTab-root:hover) &';

/** The close button of a tab. */
export const closeStyles = (theme: Theme, place: TabPlace) => {
  const { action, text } = theme.palette;
  const { rest } = closeLook(theme, theme.palette.error, atRest(place));
  const { rest: still, hot } = closeLook(theme, theme.palette.error, atHover(place));
  // On the selected pill a glyph is in the pill's word ink, so it follows the word.
  const glyph = (own: string, held: string): string => (isSolid(place) ? 'currentColor' : withWord(theme, own, held));
  return {
    marginLeft: theme.spacing(TAB_CLOSE.ml),
    padding: theme.spacing(TAB_CLOSE.p),
    width: rem(theme, TAB_CLOSE.size),
    height: rem(theme, TAB_CLOSE.size),
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    cursor: 'pointer',
    borderRadius: '50%',
    color: glyph(action.active, rest.ink),
    '&:where(:focus-visible)': { outlineColor: glyph(text.primary, closeRing(theme, atRest(place))) },
    [TAB_HOVER]: { color: glyph(action.active, still.ink) },
    '&:hover': {
      backgroundColor: hot.ground,
      color: hot.ink === still.ink ? glyph(action.active, hot.ink) : hot.ink } };
};

/** A tab's inline count pill, toned by what it asks for. */
export const countStyles = (theme: Theme, { tone, place, picked }: { tone: NonNullable<TabCount['tone']>; place: TabPlace; picked: TabsProps['color'] }) => {
  const { ground, ink, hot } = countOnTab(theme, tone, theme.palette.error, place, picked);
  return {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    height: rem(theme, COUNT_PILL.height),
    minWidth: rem(theme, COUNT_PILL.height),
    padding: theme.spacing(0, COUNT_PILL.px),
    borderRadius: rem(theme, COUNT_PILL.radius),
    fontSize: rem(theme, COUNT_PILL.fontSize),
    fontWeight: COUNT_PILL.fontWeight,
    lineHeight: 1,
    backgroundColor: ground,
    color: ink,
    [TAB_HOVER]: { color: hot },
  };
};
