import { alpha } from '@mui/material/styles/index.js';
import type { CSSObject, Theme } from '@mui/material/styles/index.js';
import { scrim } from '../../../tokens/ink';
import { rem } from '../../../tokens/relative';
import { dynamicViewportHeight } from '../../../utils/viewport';
import { DIALOG_ELEVATION, PLAIN_PAPER, raisedEdge } from '../../../utils/raised-paper';
import { contentInset, type PanelFrame } from './StackedModal.content';
import type { ModalPanelRole, PanelFullFrom, PanelMaxWidth, PanelSize, PanelWidth } from './StackedModal.types';

/** Props that drive the panel's look but must not reach the DOM. */
export interface PanelStyleProps {
  modalRole?: ModalPanelRole;
  isAnimating?: boolean;
  glass?: boolean;
  rtl?: boolean;
  customMaxWidth?: PanelMaxWidth;
  panelSize?: PanelSize;
  panelWidth?: PanelWidth | PanelFullFrom;
}

/** Style-only props, filtered out before they can land on a DOM node. */
export const STYLE_ONLY_PROPS = ['modalRole', 'isAnimating', 'glass', 'rtl', 'customMaxWidth', 'panelSize', 'panelWidth'];

/** MUI breakpoint names mapped to the pixel width they cap the panel at. */
const MAX_WIDTH_PX: Record<Exclude<PanelMaxWidth, false>, number> = {
  xs: 444,
  sm: 600,
  md: 960,
  lg: 1280,
  xl: 1920,
};

/** The scrim's opacity behind each receding panel role. */
const BACKDROP_ALPHA_BY_ROLE: Partial<Record<ModalPanelRole, number>> = {
  secondary: 0.3,
  background: 0.1,
};

const ANIMATION_BY_ROLE: Partial<Record<ModalPanelRole, string>> = {
  secondary: 'expandModal 300ms ease-in-out forwards',
  primary: 'contractModal 300ms ease-in-out forwards',
};

/** The custom property an exact-width panel's width and keyframes share. */
const EXACT_WIDTH_VAR = '--stacked-modal-width';

/** An exact-width panel settles at its own width, so its keyframes read it too. */
const EXACT_ANIMATION_BY_ROLE: Partial<Record<ModalPanelRole, string>> = {
  secondary: 'expandModalExact 300ms ease-in-out forwards',
  primary: 'contractModalExact 300ms ease-in-out forwards',
};

/** A wide panel settles at 90vw, so its keyframes must end there too, or it snaps. */
const WIDE_ANIMATION_BY_ROLE: Partial<Record<ModalPanelRole, string>> = {
  secondary: 'expandModalWide 300ms ease-in-out forwards',
  primary: 'contractModalWide 300ms ease-in-out forwards',
};

// Animation endpoints use the common lg width (60vw); the role styles set the
// exact per-breakpoint width once the animation settles.
const KEYFRAMES: CSSObject = {
  '@keyframes expandModal': {
    from: { width: '60vw', transform: 'translateX(0)' },
    to: { width: '100vw', transform: 'translateX(0)' },
  },
  '@keyframes contractModal': {
    from: { width: '100vw', transform: 'translateX(0)' },
    to: { width: '60vw', transform: 'translateX(0)' },
  },
  '@keyframes expandModalWide': {
    from: { width: '90vw', transform: 'translateX(0)' },
    to: { width: '100vw', transform: 'translateX(0)' },
  },
  '@keyframes contractModalWide': {
    from: { width: '100vw', transform: 'translateX(0)' },
    to: { width: '90vw', transform: 'translateX(0)' },
  },
  // An exact-width panel settles at its own width, carried by the custom property.
  '@keyframes expandModalExact': {
    from: { width: `var(${EXACT_WIDTH_VAR})`, transform: 'translateX(0)' },
    to: { width: '100vw', transform: 'translateX(0)' },
  },
  '@keyframes contractModalExact': {
    from: { width: '100vw', transform: 'translateX(0)' },
    to: { width: `var(${EXACT_WIDTH_VAR})`, transform: 'translateX(0)' },
  },
};

const cap = (customMaxWidth?: PanelMaxWidth): number | null =>
  customMaxWidth ? MAX_WIDTH_PX[customMaxWidth] : null;

/** One breakpoint's width: the viewport share, held under the optional px cap. */
const panelWidth = (theme: Theme, share: string, capPx: number | null): CSSObject =>
  capPx
    ? { width: `min(${share}, ${rem(theme, capPx)})`, maxWidth: rem(theme, capPx) }
    : { width: share, maxWidth: share };

const backdropStyles = (theme: Theme, modalRole?: ModalPanelRole): CSSObject => ({
  backgroundColor: scrim(theme, (modalRole && BACKDROP_ALPHA_BY_ROLE[modalRole]) ?? 0.5),
  backdropFilter: modalRole === 'primary' ? `blur(${rem(theme, 4)})` : 'none',
});

/**
 * The top panel is viewport-aware and narrows as the screen grows: full width on
 * mobile, 80vw on tablet/small desktop, 60vw on regular desktops (lg up —
 * including ~1080p/1440p/1080-wide), and 40vw only on ultra-wide screens
 * (≥2200px) so the receding panel stays visible on huge monitors. A `maxWidth`
 * prop, when given, caps it further.
 */
const primaryPanelStyles = (theme: Theme, capPx: number | null): CSSObject => ({
  [theme.breakpoints.down('sm')]: panelWidth(theme, '100%', capPx),
  [theme.breakpoints.between('sm', 'lg')]: panelWidth(theme, '80vw', capPx),
  [theme.breakpoints.up('lg')]: panelWidth(theme, '60vw', capPx),
  // A viewport width, in the theme's breakpoint unit like the three above.
  [theme.breakpoints.up(2200)]: panelWidth(theme, '40vw', capPx),
});

/**
 * `size="wide"`: 90vw up to `xl`, 75vw above it, 60vw on ultra-wide screens.
 * At 1280 that is ~1150px instead of 768px — room for a form column beside a
 * fixed ~350px sidebar — while a sliver of the page behind stays visible.
 */
const widePrimaryPanelStyles = (theme: Theme, capPx: number | null): CSSObject => ({
  [theme.breakpoints.down('sm')]: panelWidth(theme, '100%', capPx),
  [theme.breakpoints.between('sm', 'xl')]: panelWidth(theme, '90vw', capPx),
  [theme.breakpoints.up('xl')]: panelWidth(theme, '75vw', capPx),
  [theme.breakpoints.up(2200)]: panelWidth(theme, '60vw', capPx),
});

/**
 * `panelWidth`: `min(share, maxPx)` from `sm` up, the whole screen under `sm`
 * and under `fullBelowPx`. Viewport media queries only — never the panel's size.
 */
const exactPrimaryPanelStyles = (theme: Theme, exact: PanelWidth): CSSObject => {
  const width = `min(${exact.share}, ${rem(theme, exact.maxPx)})`;
  const full = { [EXACT_WIDTH_VAR]: '100%', width: '100%', maxWidth: '100%' };
  return {
    [EXACT_WIDTH_VAR]: width,
    width: `var(${EXACT_WIDTH_VAR})`,
    maxWidth: `var(${EXACT_WIDTH_VAR})`,
    [theme.breakpoints.down('sm')]: full,
    ...(exact.fullBelowPx ? { [theme.breakpoints.down(exact.fullBelowPx)]: full } : {}),
  };
};

/** The `panelWidth` that states a width of its own; one with only `fullFrom` keeps the `size` steps. */
const exactWidth = (width?: PanelWidth | PanelFullFrom): PanelWidth | undefined =>
  width && 'share' in width ? width : undefined;

/**
 * `fullFrom`: the whole screen from a viewport width AND height, in the theme's breakpoint unit.
 * Written last, over the `size` steps and the contract animation, whose end is
 * narrower than this panel.
 */
const fullFromStyles = (theme: Theme, { modalRole, panelWidth: width }: PanelStyleProps): CSSObject => {
  if (modalRole !== 'primary' || !width?.fullFrom) return {};
  const { widthPx, heightPx } = width.fullFrom;
  const { up, unit = 'px' } = theme.breakpoints;
  return {
    [`${up(widthPx)} and (min-height:${heightPx}${unit})`]: {
      width: '100%',
      maxWidth: '100%',
      animation: 'none',
    },
  };
};

/** Panels below the top one expand to full width, producing the GTM stacking effect. */
const secondaryPanelStyles = (): CSSObject => ({
  width: '100vw !important',
  maxWidth: '100vw !important',
  right: '0 !important',
  top: '0 !important',
  ...dynamicViewportHeight('height', 'maxHeight'),
  borderRadius: '0 !important',
  opacity: 0.95,
  transform: 'scale(1)',
});

const rolePanelStyles = (
  theme: Theme,
  role: ModalPanelRole | undefined,
  capPx: number | null,
  size?: PanelSize,
  exact?: PanelWidth,
): CSSObject => {
  if (role === 'primary') {
    if (exact) return exactPrimaryPanelStyles(theme, exact);
    return size === 'wide' ? widePrimaryPanelStyles(theme, capPx) : primaryPanelStyles(theme, capPx);
  }
  if (role === 'secondary') return secondaryPanelStyles();
  // Background modals stay mounted but hidden, for performance.
  if (role === 'background') return { display: 'none' };
  return {};
};

const glassStyles = (theme: Theme, glass?: boolean, role?: ModalPanelRole): CSSObject =>
  glass && role === 'primary'
    ? {
        outline: 0, // its own border is its edge
        backgroundColor: alpha(theme.palette.background.paper, 0.85),
        backdropFilter: `blur(${rem(theme, 10)})`,
        WebkitBackdropFilter: `blur(${rem(theme, 10)})`,
        border: `1px solid ${alpha(theme.palette.divider, 0.18)}`,
      }
    : {};

const animationByRole = (size?: PanelSize, exact?: PanelWidth): Partial<Record<ModalPanelRole, string>> => {
  if (exact) return EXACT_ANIMATION_BY_ROLE;
  return size === 'wide' ? WIDE_ANIMATION_BY_ROLE : ANIMATION_BY_ROLE;
};

const animationStyles = (
  isAnimating?: boolean,
  role?: ModalPanelRole,
  size?: PanelSize,
  exact?: PanelWidth,
): CSSObject => {
  const byRole = animationByRole(size, exact);
  return isAnimating ? { animation: (role && byRole[role]) ?? 'none' } : {};
};

const panelBaseStyles = (theme: Theme): CSSObject => ({
  ...PLAIN_PAPER,
  outline: 0, // the panel takes the focus with no ring
  ...raisedEdge(theme, DIALOG_ELEVATION),
  margin: 0,
  position: 'fixed',
  right: 0,
  top: 0,
  // Pinned to the DYNAMIC viewport: on iOS a `100vh` panel runs underneath the
  // browser toolbar, which parks the tail of the scroll area (the submit row)
  // out of reach. See `dynamicViewportHeight`.
  ...dynamicViewportHeight('height', 'maxHeight'),
  borderRadius: 0,
  willChange: 'transform, width, border-radius',
  transition: theme.transitions.create(
    ['width', 'max-width', 'border-radius', 'transform', 'opacity'],
    { duration: 300, easing: theme.transitions.easing.easeInOut },
  ),
});

const panelStyles = (theme: Theme, props: PanelStyleProps): CSSObject => {
  const capPx = cap(props.customMaxWidth);
  const exact = exactWidth(props.panelWidth);
  return {
    ...panelBaseStyles(theme),
    ...rolePanelStyles(theme, props.modalRole, capPx, props.panelSize, exact),
    ...glassStyles(theme, props.glass, props.modalRole),
    ...animationStyles(props.isAnimating, props.modalRole, props.panelSize, exact),
    ...fullFromStyles(theme, props),
  };
};

/** The full rule set for the sliding panel's Dialog root. */
export const dialogRootStyles = (theme: Theme, props: PanelStyleProps): CSSObject => ({
  direction: props.rtl ? 'rtl' : 'ltr',
  // The dialog's OWN backdrop only: a descendant selector also reached the
  // backdrop of any sheet or drawer rendered inside the panel, and blurred the
  // very panel that sheet sits on.
  '& > .MuiBackdrop-root': backdropStyles(theme, props.modalRole),
  '& .MuiDialog-container': { alignItems: 'flex-start', justifyContent: 'flex-end' },
  '& .MuiDialog-paper': panelStyles(theme, props),
  ...KEYFRAMES,
});

export const titleStyles = (theme: Theme, rtl?: boolean, gutter?: number): CSSObject => ({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  padding: gutter === undefined ? theme.spacing(2, 2.5) : theme.spacing(gutter),
  borderBottom: `1px solid ${theme.palette.divider}`,
  direction: rtl ? 'rtl' : 'ltr',
});

export const titleLeftStyles = (theme: Theme): CSSObject => ({
  display: 'flex',
  alignItems: 'center',
  gap: theme.spacing(1.5),
  flex: 1,
});

export const titleRightStyles = (theme: Theme): CSSObject => ({
  display: 'flex',
  alignItems: 'center',
  gap: theme.spacing(1),
});

export const loadingOverlayStyles = (theme: Theme): CSSObject => ({
  position: 'absolute',
  top: 0,
  left: 0,
  right: 0,
  bottom: 0,
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  justifyContent: 'center',
  backgroundColor: alpha(theme.palette.background.paper, 0.8),
  zIndex: 9999,
});

export const modalContentStyles = (theme: Theme, frame: PanelFrame = {}): CSSObject => ({
  padding: theme.spacing(contentInset(frame).all),
  ...(frame.fillContent ? { paddingBottom: 0, height: '100%', boxSizing: 'border-box' } : {}),
  // MUI's DialogContent defaults to `overflow-y: auto`, but inside a panel it is
  // NOT the element that scrolls — ModalBody above it is, and this box always
  // ends up exactly as tall as its own content. A scroll container that never
  // scrolls is still the containing block for every `position: sticky`
  // descendant, so a sticky header anchored here gets zero travel and rides the
  // content out of view: sticky, and pinned to nothing. Handing the overflow
  // back to ModalBody makes the panel's own scroller the anchor.
  overflowY: 'visible',
});
