import Close from '@mui/icons-material/Close';
import MuiAlert from '@mui/material/Alert/index.js';
import Collapse from '@mui/material/Collapse/index.js';
import IconButton from '@mui/material/IconButton/index.js';
import { styled, useTheme } from '@mui/material/styles/index.js';
import type { Theme } from '@mui/material/styles/index.js';
import React from 'react';

import { alertNotice, type Notice } from '../../../tokens/notice';
import { backOnPage } from '../../../tokens/page-around';

import { AlertContent } from './Alert.content';
import { ALERT_CLOSE_CLASS, pointerInkStyles } from './Alert.ink';
import { resolveAlertProps, resolveAnnouncement, testIdFor } from './Alert.helpers';
import { placeIcon } from './Alert.icon';
import { resolveIconPlacement } from './Alert.placement';
import {
  ACTIVE,
  ALERT_EASING,
  ALERT_RADIUS_UNITS,
  ALERT_TRANSITION_MS,
  CLOSE_DELAY_MS,
  COLLAPSE_MS,
  FADE_IN,
  FOCUS,
  seconds,
} from './Alert.metrics';
import {
  alertCloseStyles,
  alertEmphasisStyles,
  alertLayoutStyles,
  alertVariantStyles,
  fadeInScale,
  getColorFromTheme,
  getVariantIcon,
  glowShadow,
} from './Alert.styles';
import type { AlertColor } from '@mui/material/Alert/index.js';
import type { AlertProps } from './Alert.types';
import { OnPage } from '../../../platform/on-page';
import { resolveTestId, withoutTestIdProps } from '../../../platform/test-id';
import { rem } from '../../../tokens/relative';
import { plainIconPress } from '../../form/Button/Button.styles';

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
 * the ink's side, which is what the state's own inks answer (`Alert.ink.ts`).
 * Its colour is the notice's: the mode's absolute, and BLACK in both modes for
 * `gradient` (owner decision, FUT-4516), whose white ink by night it moves away from.
 *
 * The glow is COMPOSED rather than replaced, so hovering a glowing alert keeps
 * its glow; `glowStyles` gave up its `!important` for this.
 */
const pointerShadow = (theme: Theme, notice: Notice, glow: boolean, tint: string): string =>
  [`inset 0 0 0 100vmax ${tint}`, glow ? glowShadow(theme, notice) : null].filter(Boolean).join(', ');

const StyledAlert = styled(MuiAlert, {
  shouldForwardProp: (prop) =>
    !['customVariant', 'notice', 'glow', 'pulse', 'animate', 'dense'].includes(prop as string),
})<{
  customVariant?: string;
  notice: Notice;
  glow?: boolean;
  pulse?: boolean;
  animate?: boolean;
  dense?: boolean;
}>(({ theme, customVariant, notice, glow, pulse, animate, dense }) => {
  const withTint = (tint: string): string => pointerShadow(theme, notice, Boolean(glow), tint);
  const ink = pointerInkStyles(notice);

  return {
    borderRadius: theme.spacing(ALERT_RADIUS_UNITS),
    transition: `${transition}, box-shadow ${seconds(ACTIVE.ms)} ${ALERT_EASING}`,
    position: 'relative',
    overflow: 'hidden',
    animation: animate ? `${fadeInScale(theme)} ${seconds(FADE_IN.ms)} ease-out` : 'none',
    willChange: 'transform, opacity',

    ...alertLayoutStyles(theme, notice, dense),
    ...ink.rest,
    ...alertCloseStyles(theme, notice),

    // Hover: one tint step, and nothing that moves. An alert is a surface
    // rather than a control, so the pointer only needs telling it is here. The
    // icon keeps its own place for the same reason — it is the variant's
    // meaning, not an affordance to animate. Its inks are the hovered ones.
    '&:hover': {
      boxShadow: withTint(notice.shade.hover),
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
      boxShadow: withTint(notice.shade.press),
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
      outline: `${rem(theme, FOCUS.ringWidth)} solid ${notice.ring}`,
      outlineOffset: rem(theme, FOCUS.offset),
    },

    ...alertVariantStyles(theme, customVariant, notice),
    ...alertEmphasisStyles(theme, notice, Boolean(glow), Boolean(pulse)),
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
    className={ALERT_CLOSE_CLASS}
    data-testid={testIdFor(dataTestId, 'close')}
    aria-label={label}
    color="inherit"
    size="small"
    disableFocusRipple
    onClick={onClose}
    sx={(theme) => ({ ...plainIconPress(theme), transition })}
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

export const Alert = React.forwardRef<HTMLDivElement, AlertProps>((alertProps, ref) => {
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
    dense,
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
  // Calculated out here, on what lies AROUND the alert: inside, `OnPage` has already said the ground is the alert's own.
  const notice = alertNotice(theme, { variant, role: getColorFromTheme(backOnPage(theme), color || variant), glow, pulse });
  const [open, setOpen] = React.useState(true);
  const [isClosing, setIsClosing] = React.useState(false);

  const handleClose = () => {
    setIsClosing(true);
    window.setTimeout(() => {
      setOpen(false);
      onClose?.();
    }, CLOSE_DELAY_MS);
  };

  const { slot, titleIcon } = placeIcon({
    icon: showIcon ? (icon ?? getVariantIcon(variant)) : null,
    own: icon === undefined || icon === null,
    dataTestId,
    hasTitle: Boolean(title),
    placement: resolveIconPlacement(theme, iconPlacement),
  });

  return (
    <Collapse in={open && !isClosing} timeout={COLLAPSE_MS}>
      <OnPage own={notice.stands}>
        <StyledAlert
          ref={ref}
          data-testid={dataTestId}
          severity={toMuiSeverity(variant)}
          customVariant={variant}
          notice={notice}
          glow={glow}
          pulse={pulse}
          animate={animate}
          dense={dense}
          icon={slot}
          role={announcement.role}
          aria-live={announcement['aria-live']}
          aria-atomic={ariaAtomic}
          tabIndex={0}
          action={dismissButton(alertProps, dataTestId, handleClose)}
          {...props}
        >
          <AlertContent title={title} description={description} titleIcon={titleIcon} dataTestId={dataTestId}>
            {children}
          </AlertContent>
        </StyledAlert>
      </OnPage>
    </Collapse>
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
