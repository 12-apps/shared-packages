import Close from '@mui/icons-material/Close';
import MuiAlert from '@mui/material/Alert/index.js';
import Collapse from '@mui/material/Collapse/index.js';
import IconButton from '@mui/material/IconButton/index.js';
import { alpha, styled, useTheme } from '@mui/material/styles/index.js';
import type { CSSObject, Theme } from '@mui/material/styles/index.js';
import React from 'react';

import { absoluteInk, modeInk } from '../../../tokens/ink';

import { AlertContent } from './Alert.content';
import { gradientGround } from './Alert.gradient';
import { pointerInkStyles } from './Alert.ink';
import { resolveAlertProps, resolveAnnouncement, testIdFor } from './Alert.helpers';
import { useDismiss } from './Alert.dismiss';
import { placeIcon } from './Alert.icon';
import { resolveIconPlacement } from './Alert.placement';
import { alertEdge, alertGround } from './own-ground';
import type { AlertPalette } from './Alert.metrics';
import {
  ACTIVE,
  GLOW,
  ALERT_EASING,
  ALERT_RADIUS_UNITS,
  ALERT_TRANSITION_MS,
  CLOSE_BUTTON,
  COLLAPSE_MS,
  FADE_IN,
  FOCUS,
  HOVER,
  seconds,
} from './Alert.metrics';
import {
  alertEmphasisStyles,
  alertLayoutStyles,
  alertVariantStyles,
  fadeInScale,
  getColorFromTheme,
  getVariantIcon,
} from './Alert.styles';
import type { AlertColor } from '@mui/material/Alert/index.js';
import type { AlertProps } from './Alert.types';
import { resolveTestId, withoutTestIdProps } from '../../../platform/test-id';
import { OnPageTheme } from '../../../provider/PageTheme';
import { themeUnder } from '../../../tokens/page-around';
import { rem, rems } from '../../../tokens/relative';

const transition = `all ${seconds(ALERT_TRANSITION_MS)} ${ALERT_EASING}`;

// Define animations
/**
 * The pointer states' shadow: a flat tint, plus the glow when the alert has one.
 *
 * The tint is an inset spread at 100vmax, which always exceeds the element, so
 * it covers the surface edge to edge. It paints ABOVE the background and BELOW
 * the content, so it never dims the ink itself — see `ACTIVE` in
 * `Alert.metrics.ts` for why a layer replaced the opacity dip and the
 * brightness multiplier that each preceded it. It does move the surface toward
 * the ink's side, which is the contrast `pointerInkStyles` (`Alert.ink.ts`)
 * wins back by stepping the message's words the same way.
 *
 * The glow is COMPOSED rather than replaced, so hovering a glowing alert keeps
 * its glow; `glowStyles` gave up its `!important` for this.
 */
function pointerShadow(
  theme: Theme,
  colorPalette: AlertPalette,
  glow: boolean,
  variant: string | undefined,
): (alpha_: number) => string {
  // The tint moves the surface TOWARD the mode's absolute — the side the ink
  // is on — for every variant but one: the contrast cost `pointerInkStyles`
  // pays back.
  //
  // `gradient` is tinted toward BLACK in both modes (owner decision, FUT-4516).
  // In light mode black is its dark ink's side, as for the others. In dark mode
  // its ink is white, and a white layer would close on it; a black one moves
  // the surface away from the ink, so the contrast RISES under the pointer and
  // the deep sweep holds without being pushed toward black at rest.
  const ink = variant === 'gradient' ? absoluteInk(theme).black : modeInk(theme);
  const glowShadow = glow
    ? `0 0 ${rems(theme, GLOW.blur, GLOW.spread)} ${alpha(colorPalette.main, GLOW.alpha)}`
    : null;
  return (alpha_) =>
    [`inset 0 0 0 100vmax ${alpha(ink, alpha_)}`, glowShadow].filter(Boolean).join(', ');
}

/** What a block says about the icon's slot. */
const slotOf = (block: CSSObject): CSSObject => (block['.MuiAlert-icon'] ?? {}) as CSSObject;

/**
 * The variant's look, to be spread after the layout. Both name the icon's slot:
 * the layout places it, the look colours it. A spread alone would keep only the
 * colour, so the two are added together here.
 */
function lookOverLayout(theme: Theme, variant: string | undefined, palette: AlertPalette, edge?: string): CSSObject {
  const look = alertVariantStyles(theme, variant, palette, edge);
  const layout = alertLayoutStyles(theme, palette);
  return { ...look, '.MuiAlert-icon': { ...slotOf(layout), ...slotOf(look) } };
}

const StyledAlert = styled(MuiAlert, {
  shouldForwardProp: (prop) =>
    !['customVariant', 'customColor', 'ringColor', 'edgeColor', 'glow', 'pulse', 'animate'].includes(prop as string),
})<{
  customVariant?: string;
  customColor?: string;
  /** The focus ring lies outside the alert, so its colour is the one of what is around it. */
  ringColor?: string;
  edgeColor?: string;
  glow?: boolean;
  pulse?: boolean;
  animate?: boolean;
}>(({ theme, customVariant, customColor, ringColor, edgeColor, glow, pulse, animate }) => {
  const colorPalette = getColorFromTheme(theme, customColor || customVariant || 'info');

  const withTint = pointerShadow(theme, colorPalette, Boolean(glow), customVariant);
  const ink = pointerInkStyles(theme, customVariant);

  return {
    borderRadius: theme.spacing(ALERT_RADIUS_UNITS),
    transition: `${transition}, box-shadow ${seconds(ACTIVE.ms)} ${ALERT_EASING}`,
    position: 'relative',
    overflow: 'hidden',
    animation: animate ? `${fadeInScale(theme)} ${seconds(FADE_IN.ms)} ease-out` : 'none',
    willChange: 'transform, opacity',

    ...alertLayoutStyles(theme, colorPalette),
    ...ink.rest,

    // Hover: one tint step, and nothing that moves. An alert is a surface
    // rather than a control, so the pointer only needs telling it is here. The
    // icon keeps its own place for the same reason — it is the variant's
    // meaning, not an affordance to animate. The message's ink steps too.
    '&:hover': {
      boxShadow: withTint(HOVER.tintAlpha),
      ...ink.hover,

      '&::before': {
        opacity: 1,
      },
    },

    // Press: a 20% tint, landing at once and easing back. Still no geometry.
    //
    // `transition: none` here is what makes the dip INSTANT: a click's
    // `:active` lasts about as long as the finger is down, so easing into it
    // would be cut off in its first tenth and read as a flicker. The ease is on
    // the way back, governed by the root.
    //
    // Neither `:hover` nor `:focus-visible` may declare `transition`, and that
    // is not a style preference. `:active` under a mouse ALWAYS implies
    // `:hover`, so a bare shorthand in the hover block outranks the root's
    // (0,2,0 beats 0,1,0) and silently resets the timing this state rests on.
    //
    // The `:not(:has(…))` names CONTROLS, not any descendant. `:active`
    // matches an ancestor of whatever is pressed, so dismissing an alert
    // dimmed the alert being dismissed and pressing a call to action dimmed
    // the message explaining it. Excluding `:has(:active)` wholesale does not
    // work and was the first attempt: pressing the TEXT makes that text
    // `:active` too, so the guard matched on every press and the state never
    // fired at all.
    '&:active:not(:has(button:active, a:active, [role="button"]:active))': {
      boxShadow: withTint(ACTIVE.tintAlpha),
      transition: 'none',
      ...ink.press,
    },

    // Focus: `:focus-visible`, not `:focus-within`.
    //
    // The alert carries `tabIndex={0}`, so a MOUSE CLICK focused it and painted
    // the ring — a keyboard affordance answering a pointer, which is what made
    // clicking one look like an error state. `:focus-visible` is the browser's
    // own answer to "did this focus come from the keyboard": the ring stays for
    // whoever tabs here and never fires on a click.
    //
    // One ring, not three. It was a 3px outline at 3px offset UNDER a 6px halo,
    // and stacking two rings on one edge is what read as unfinished rather than
    // as emphasis.
    // It declares no `transition`: `outline-style` is discrete, so the ring
    // arrives at full width with only its COLOUR easing — from `currentcolor`,
    // the near-black alert ink, to the blue. That is a visible dark flash on
    // every keyboard focus, and it would also outrank the root's opacity
    // transition the way the hover block did.
    '&:focus-visible': {
      outline: `${rem(theme, FOCUS.ringWidth)} solid ${alpha(ringColor ?? colorPalette.main, FOCUS.ringAlpha)}`,
      outlineOffset: rem(theme, FOCUS.offset),
    },

    ...lookOverLayout(theme, customVariant, colorPalette, edgeColor),
    ...alertEmphasisStyles(theme, colorPalette, Boolean(glow), Boolean(pulse)),
  };
});

// glass and gradient are our own looks with no MUI severity of their own; both
// borrow info's. danger is MUI's error.
const MUI_SEVERITY: Record<string, AlertColor> = {
  danger: 'error',
  glass: 'info',
  gradient: 'info',
};

const toMuiSeverity = (variant: string): AlertColor =>
  MUI_SEVERITY[variant] ?? (variant as AlertColor);

const AlertCloseButton: React.FC<{ dataTestId?: string; label: string; onClose: () => void }> = ({
  dataTestId,
  label,
  onClose,
}) => (
  <IconButton
    data-testid={testIdFor(dataTestId, 'close')}
    aria-label={label}
    color="inherit"
    size="small"
    onClick={onClose}
    sx={(theme) => ({
      transition,
      opacity: CLOSE_BUTTON.opacity,
      // Opacity and a wash only: the button used to spin 90deg and grow 1.1,
      // which drew the eye to the dismiss rather than to the message.
      '&:hover': {
        opacity: 1,
        backgroundColor: alpha(theme.palette.action.hover, CLOSE_BUTTON.washAlpha),
      },
      // A REAL ring, on the keyboard-only selector.
      //
      // This used to be `&:focus` setting `outline: 'none'` over a
      // `rgba(0,0,0,0.1)` wash — 1.25:1 against the info surface, and MUI's
      // ButtonBase already sets `outline: 0`, so there was no UA fallback
      // either. It went unnoticed while the ROOT still matched `:focus-within`
      // and drew a ring around the whole alert; moving the root to
      // `:focus-visible` took that away and left this button with no visible
      // focus at all. `Banner`'s dismiss already draws its own outline, so
      // this is also what keeps the two surfaces telling a keyboard user the
      // same thing.
      '&:focus-visible': {
        opacity: 1,
        // `currentColor` is the alert's own ink, inherited through
        // `color="inherit"`, so the ring is drawn in whatever colour was
        // already chosen to be READ on this surface. Measured 11.2:1 on the
        // semantic variants; `gradient`'s ink is derived to hold 4.5:1 or more
        // across its sweep with the shimmer UNDER the words (`Alert.gradient.ts`).
        //
        // That is a reasoned choice, not a test-backed one, and the difference
        // matters: `alert-contrast.test.tsx` covers the ink of the four
        // semantic variants only — its `glass` case asserts the pane's alpha
        // rather than its ink, and `gradient` has its own file. A
        // translucent surface's contrast depends on what sits behind it, which
        // is why that test stops where it does and why this comment does not
        // borrow a guarantee it never made.
        outline: `${rem(theme, FOCUS.ringWidth)} solid currentColor`,
        outlineOffset: rem(theme, FOCUS.offset),
        backgroundColor: alpha(theme.palette.action.focus, CLOSE_BUTTON.washAlpha),
      },
    })}
  >
    <Close fontSize="inherit" />
  </IconButton>
);

/**
 * The dismiss button, or nothing.
 *
 * Reads `closeLabel` straight off the props rather than through the
 * `definedProps` merge, which would widen it to `string | undefined` and hand
 * the button an empty name. The UNION in `AlertProps` guarantees the label
 * wherever `closable` is true — that narrowing is gone inside the component,
 * which is why the fallback below exists and why it is unreachable.
 */
function dismissButton(
  props: AlertProps,
  dataTestId: string | undefined,
  onClose: () => void,
): React.JSX.Element | null {
  if (!props.closable) return null;
  return <AlertCloseButton dataTestId={dataTestId} label={props.closeLabel} onClose={onClose} />;
}

/** MUI's `Paper` puts what it holds on the page again; what lets the ground through keeps the theme around it. */
const SEE_THROUGH = { component: 'div' } as const;

const AlertOnPaper = React.forwardRef<HTMLDivElement, AlertProps & { ringColor: string; edgeColor: string }>(({ ringColor, edgeColor, ...alertProps }, ref) => {
  const {
    variant,
    color,
    glow,
    pulse,
    icon,
    showIcon,
    onClose,
    title,
    description,
    children,
    animate,
    iconPlacement,
    role: _role, announce: _announce, // resolved from `alertProps` — see `resolveAnnouncement`
    'aria-atomic': ariaAtomic,
    ...others
  } = resolveAlertProps(alertProps);

  // Every spelling of the test id the shared contract allows, mapped to the
  // one the DOM reads and defaulted to `alert`; the native Alert does the same.
  const dataTestId = resolveTestId(others, 'alert');
  // Then the dismiss union, which `dismissButton` reads off `alertProps` rather
  // than through this destructure — so without this strip it rides `...props`
  // onto the DOM. `ALERT_DEFAULTS` supplies `closable: false`, so that happened
  // on EVERY alert, not only the closable ones.
  const props = withoutAlertOnlyProps(withoutTestIdProps(others));

  // Depends on `variant`, so it cannot live in the static defaults above.
  const announcement = resolveAnnouncement(alertProps, variant);
  const theme = useTheme();
  const { shown, handleClose } = useDismiss(onClose);
  const severity = toMuiSeverity(variant);

  const { slot, titleIcon } = placeIcon({
    icon: showIcon ? (icon ?? getVariantIcon(variant)) : null,
    own: icon === undefined || icon === null,
    dataTestId,
    hasTitle: Boolean(title),
    placement: resolveIconPlacement(theme, iconPlacement),
  });

  return (
    <Collapse in={shown} timeout={COLLAPSE_MS}>
      <StyledAlert
        ref={ref}
        data-testid={dataTestId}
        {...(variant === 'glass' || variant === 'gradient' ? SEE_THROUGH : {})}
        severity={severity}
        customVariant={variant}
        customColor={color}
        ringColor={ringColor}
        edgeColor={edgeColor}
        glow={glow}
        pulse={pulse}
        animate={animate}
        icon={slot}
        role={announcement.role}
        aria-live={announcement['aria-live']}
        aria-atomic={ariaAtomic}
        tabIndex={0}
        action={dismissButton(alertProps, dataTestId, handleClose)}
        {...props}
      >
        <OnPageTheme paper={false} fill={variant === 'gradient' ? gradientGround(theme, getColorFromTheme(theme, color || variant)) : null}>
          <AlertContent title={title} description={description} titleIcon={titleIcon} dataTestId={dataTestId}>
            {children}
          </AlertContent>
        </OnPageTheme>
      </StyledAlert>
    </Collapse>
  );
});

AlertOnPaper.displayName = 'AlertOnPaper';

/** The alert paints a ground of its own ({@link alertGround}), and what it holds is drawn on that. */
export const Alert = React.forwardRef<HTMLDivElement, AlertProps>((props, ref) => {
  const theme = useTheme();
  const { variant, color } = resolveAlertProps(props);
  const own = color || variant;
  return (
    <OnPageTheme {...alertGround(theme, variant)}>
      <AlertOnPaper ref={ref} {...props} ringColor={getColorFromTheme(theme, own).main} edgeColor={alertEdge(theme, getColorFromTheme(themeUnder(theme), own))} />
    </OnPageTheme>
  );
});

/**
 * The props `Alert` OWNS, which must never reach the DOM.
 *
 * `AlertProps` extends MUI's, whose rest-spread is how a host's real HTML
 * attributes get onto the root — so the same spread carries the alert's own
 * configuration unless it is named here. Everything else the component consumes
 * leaves through the destructure above; these two do not, because
 * `dismissButton` reads them off the original props to keep the dismiss union's
 * narrowing intact.
 *
 * Exported so a test can render an alert carrying every name on it and assert
 * none reaches the DOM — the check that would have caught `closable`.
 */
export const ALERT_ONLY_PROPS = ['closable', 'closeLabel'] as const;

function withoutAlertOnlyProps<P extends object>(rest: P): P {
  const html = { ...rest } as Record<string, unknown>;
  for (const key of ALERT_ONLY_PROPS) delete html[key];
  return html as P;
}

Alert.displayName = 'Alert';
