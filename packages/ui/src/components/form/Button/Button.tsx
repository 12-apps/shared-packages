import MuiButton from '@mui/material/Button/index.js';
import CircularProgress from '@mui/material/CircularProgress/index.js';
import { styled } from '@mui/material/styles/index.js';
import type { Theme } from '@mui/material/styles/index.js';
import * as React from 'react';

import { resolveButtonProps } from './Button.helpers';
import { yieldToGround } from './Button.on-ground';
import { pressRippleStyles } from './Button.ripple';
import { buttonHeldStyles, heldFocusRing } from './Button.held';
import { ButtonProgressContent, buttonProgressStyles, useButtonPress } from './Button.progress';
import { BUTTON_ICON_GLYPH_SIZE } from './Button.metrics';
import { childTestId, resolveTestId, withoutTestIdProps } from '../../../platform/test-id';
import { OnPageTheme, useHeldRoot, useHeldTheme } from '../../../provider/PageTheme';
import { fieldRadius } from '../../../tokens/field-radius';
import { pageAround } from '../../../tokens/page-around';
import { rem } from '../../../tokens/relative';
import type { Ground } from '../../../tokens/surface-theme';
import {
  buttonEmphasisStyles,
  buttonVariantStyles,
  getColorFromTheme,
  iconAlignmentStyles,
  buttonInk,
  buttonSize,
  rippleUnderLabelStyles,
  buttonUnderlineStyles,
  buttonLabelStartStyles,
  buttonEmphasis,
  buttonInline,
  onFillText,
} from './Button.styles';
import { buttonGround } from './Button.variants';
import { focusRippleFor } from './Button.focus';
import type { ButtonComponent, ButtonProps } from './Button.types';

const StyledButton = styled(MuiButton, {
  shouldForwardProp: (prop) =>
    ['glow', 'pulse', 'loading', 'customVariant', 'customColor', 'ripple', 'progressing', 'held', 'busy', 'underline', 'labelAlign'].indexOf(
      prop as string,
    ) === -1,
})<{
  customVariant?: string;
  customColor?: string;
  glow?: boolean;
  pulse?: boolean;
  ripple?: boolean;
  progressing?: boolean;
  held?: boolean;
  busy?: boolean;
  underline?: boolean;
  labelAlign?: ButtonProps['labelAlign'];
  'data-own-paint'?: string;
}>(({ theme, customVariant, customColor = 'primary', glow, pulse, progressing, held, busy, underline, labelAlign, 'data-own-paint': ownPaint }) => {
  const colorPalette = getColorFromTheme(theme, customColor);
  const painted = buttonVariantStyles(theme, customVariant, colorPalette, customColor);

  return {
    textTransform: 'none',
    fontWeight: 500,
    borderRadius: fieldRadius(theme),
    transition: 'all 0.3s ease',
    position: 'relative',
    overflow: 'hidden',
    ...rippleUnderLabelStyles(pulse),
    // A pulse button keeps MUI's ripple layer (over the label), so it keeps MUI's ripple colour too.
    ...pressRippleStyles(theme, pulse ? undefined : customVariant, buttonInk(theme, customVariant, colorPalette, customColor), colorPalette.main),
    ...iconAlignmentStyles(theme),
    ...onFillText(customVariant),
    ...(ownPaint === undefined ? painted : yieldToGround(painted)),
    ...buttonEmphasisStyles(theme, colorPalette, glow, pulse, customVariant, customColor),
    ...(progressing ? buttonProgressStyles(theme, customColor) : {}),
    ...(held ? buttonHeldStyles(theme) : {}),
    // Loading keeps keyboard focus now (FUT-5466), so it needs a ring the
    // disabled look does not draw — the same one a held button gets.
    ...(busy ? heldFocusRing(theme) : {}),
    ...(underline ? buttonUnderlineStyles : {}),
    ...(labelAlign === 'start' ? buttonLabelStartStyles : {}),
  };
});

/** Our six variants collapse onto MUI's three; only outline and text differ. */
const muiVariantFor = (variant?: string): 'outlined' | 'text' | 'contained' => {
  if (variant === 'outline') return 'outlined';
  return variant === 'text' ? 'text' : 'contained';
};

type MuiButtonColor = 'inherit' | 'primary' | 'secondary' | 'success' | 'warning' | 'info' | 'error';

/**
 * Our five sizes collapse onto MUI's three, so the rendered class NAMES the
 * size the button actually is (12-74).
 *
 * It was never forwarded, so every button — `xs` through `xl` — carried
 * `MuiButton-sizeMedium`. The pixels were right (they come from `buttonSize`'s
 * `sx`, which still decides them) but the DOM said "medium" about a large
 * button: a test could never assert the size, and devtools lied to whoever
 * opened them.
 *
 * MUI's own size styles are padding, font-size and the icon glyph. The first
 * two are overridden by that same `sx`; the third is pinned by
 * `BUTTON_ICON_GLYPH_SIZE`, so forwarding this moves nothing on screen.
 */
const muiSizeFor = (size: NonNullable<ButtonProps['size']>): 'small' | 'medium' | 'large' => {
  if (size === 'xs' || size === 'sm') return 'small';
  return size === 'md' ? 'medium' : 'large';
};

/** `danger` and `neutral` are ours; the rest are MUI's own names already. */
const muiColorFor = (color: NonNullable<ButtonProps['color']>): MuiButtonColor => {
  if (color === 'danger') return 'error';
  return color === 'neutral' ? 'inherit' : color;
};

/**
 * The icon slot's font-size, pinned on the wrapper this component already owns
 * (12-74).
 *
 * MUI writes 18/20/22 there off its own `size`, and that prop is now forwarded,
 * so a glyph that takes its size by INHERITANCE would start moving with the
 * button — measured at 18px on `xs` and 22px on `lg` against the 20px every
 * size has always drawn. See {@link BUTTON_ICON_GLYPH_SIZE} for what that does
 * and does not reach.
 *
 * Written as an inline style rather than a selector in `sx` because MUI's own
 * rule sits on the start/end-icon span itself. Beating it from the root means
 * winning a specificity contest at a distance — true in a browser, but not
 * something a test can hold, since jsdom resolves `getComputedStyle` by
 * document order and never by specificity. Inline wins both, and it sits on the
 * one element we already render for this glyph.
 *
 * Through the theme's type scale (FUT-2594): `1.25rem` at MUI's defaults, which
 * is the 20px MUI was emitting before at a 16px root.
 */
const iconGlyphStyle = (theme: Theme) => ({ fontSize: rem(theme, BUTTON_ICON_GLYPH_SIZE) });

/**
 * The label while the button loads (FUT-3646): still in the DOM and in the
 * accessibility tree, only transparent. The spinner used to REPLACE it, which
 * left the button with no accessible name — a screen reader on it heard just
 * "button, dimmed" — and let it shrink to the spinner's width mid-press.
 *
 * `opacity`, never `visibility: hidden` or `display: none`: those two take the
 * text out of the accessibility tree, which is the bug again.
 */
const LOADING_LABEL_STYLE: React.CSSProperties = { opacity: 0 };

/** The spinner, centred over the label it stands in for. */
const LOADING_SPINNER_STYLE: React.CSSProperties = {
  position: 'absolute',
  inset: 0,
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
};

/**
 * The icon slot while loading keeps its glyph, transparent like the label
 * (FUT-3646): dropping it made an icon-and-label button jump 28px narrower the
 * moment it started loading, and a square icon button turn into a 64px slab.
 */
const iconSlotStyle = (theme: Theme, loading: boolean | undefined): React.CSSProperties =>
  loading ? { ...iconGlyphStyle(theme), ...LOADING_LABEL_STYLE } : iconGlyphStyle(theme);

/** The children, or — while loading — the children made transparent under a spinner. */
function ButtonLabel({
  loading,
  theme,
  ground,
  testId,
  children,
}: {
  loading: boolean;
  theme: Theme;
  ground: Ground | null;
  testId: (suffix: string) => string | undefined;
  children: React.ReactNode;
}): React.ReactElement {
  const held = <OnPageTheme paper={false} fill={ground}>{children}</OnPageTheme>;
  if (!loading) return held;
  return (
    <>
      <span style={LOADING_LABEL_STYLE} data-testid={testId('busy-label')}>
        {held}
      </span>
      <span style={LOADING_SPINNER_STYLE}>
        <CircularProgress size={rem(theme, 16)} color="inherit" data-testid={testId('loading')} />
      </span>
    </>
  );
}

/**
 * The fill its label and icon stand on: a disabled, busy or held button paints a grey or a wash of its own.
 * A disabled gradient keeps its stops as typed; inside a filled surface its icon is inked for them.
 */
const groundOf = (theme: Theme, press: ReturnType<typeof useButtonPress>, { variant, color = 'primary' }: Pick<ButtonProps, 'variant' | 'color'>): Ground | null => {
  if (press.busy || press.held) return null;
  const ground = buttonGround(theme, variant, getColorFromTheme(theme, color), color);
  if (!press.disabled && !press.ariaDisabled) return ground;
  return variant === 'gradient' && pageAround(theme) && ground?.typed ? { fills: ground.typed } : null;
};

/** What the button holds: its progress while one runs, else its label. */
function ButtonContent({
  progress,
  ...label
}: React.ComponentProps<typeof ButtonLabel> & {
  progress: ButtonProps['progress'];
}): React.ReactElement {
  if (progress) return <ButtonProgressContent progress={progress} testId={label.testId} />;
  return <ButtonLabel {...label} />;
}

interface KeepFocusProps {
  keepFocus?: boolean;
  onMouseDown?: React.MouseEventHandler<HTMLButtonElement>;
}

/**
 * `keepFocus`, taken off the props MUI sees: with it, the mousedown's default
 * — the step that moves focus onto the button — is cancelled; the press, the
 * click and the ripple all still happen, and the caller's own `onMouseDown`
 * runs either way.
 */
function keepingFocus<P extends KeepFocusProps>({ keepFocus, ...props }: P): Omit<P, 'keepFocus'> {
  if (!keepFocus) return props;
  const { onMouseDown } = props;
  return {
    ...props,
    onMouseDown: (event: React.MouseEvent<HTMLButtonElement>) => {
      event.preventDefault();
      onMouseDown?.(event);
    },
  };
}

/** The icon, wrapped in its test-id slot; none while the button shows progress. */
function iconSlot({
  icon,
  progress,
  loading,
  theme,
  ground,
  testId,
}: Pick<ButtonProps, 'icon' | 'progress' | 'loading'> & {
  theme: Theme;
  ground: Ground | null;
  testId: (suffix: string) => string | undefined;
}): React.ReactElement | undefined {
  if (!icon || progress) return undefined;
  return (
    <span data-testid={testId('icon')} style={iconSlotStyle(theme, loading)}>
      <OnPageTheme paper={false} fill={ground}>{icon}</OnPageTheme>
    </span>
  );
}

/**
 * An icon and nothing else — the shape that should render square.
 *
 * A separate predicate rather than three clauses inline: the component function
 * is already at the complexity ceiling, and "what counts as an icon button" is
 * a rule worth naming anyway. Loading does not change it: the icon stays,
 * transparent under the spinner, so the button keeps its square.
 */
function isIconOnly({ icon, children }: Pick<ButtonProps, 'icon' | 'children'>): boolean {
  return icon != null && children == null;
}

/**
 * The root's classes: `active`, and `Mui-disabled` while loading — a loading
 * button is not natively disabled (FUT-5466) but still LOOKS disabled, and MUI
 * paints that look from this one class, so it is set by hand.
 */
function buttonClassName(active: boolean | undefined, busy: boolean, className: string | undefined): string | undefined {
  return [active ? 'active' : '', busy ? 'Mui-disabled' : '', className].filter(Boolean).join(' ') || undefined;
}

/** Whether a `className` or an `sx` may colour the button too; a function or a list may hold any colour. */
const mayBePainted = ({ className, sx }: Pick<ButtonProps, 'className' | 'sx'>): boolean =>
  className !== undefined || (sx != null && (Array.isArray(sx) || typeof sx === 'function' || 'color' in sx));

/**
 * The colour a button with no fill states, `''` for the default: its ink was picked for the page, so a
 * ground of another colour picks one that reads there (`pageInksOn`). Where a `className` or an `sx`
 * may colour it too, it is named apart: the ground offers the ink, and a colour the caller typed wins.
 * `data-glass` tells the one quiet variant that rests on a wash of its own.
 */
function pageInk({ variant = 'solid', color, className, sx }: ButtonProps): { 'data-page-ink'?: string; 'data-own-paint'?: string; 'data-glass'?: '' } {
  if (variant === 'solid' || variant === 'gradient') return {};
  return { [mayBePainted({ className, sx }) ? 'data-own-paint' : 'data-page-ink']: color ?? '', ...(variant === 'glass' ? { 'data-glass': '' } : {}) };
}

/**
 * The design system's button.
 *
 * Typed as an `OverridableComponent` (12-70) rather than a plain `forwardRef`,
 * which is how MUI models a component that can render as something else. The
 * practical difference is one line at a call site:
 *
 * ```tsx
 * <Button component={Link} to="/account/compras/42">Acompanhar pedido</Button>
 * ```
 *
 * `to` is typed here because the generic carries the target component's own
 * props through. A plain `component?: React.ElementType` — what this was —
 * accepts the component and throws its props away, so `to` typechecked
 * nowhere even though it arrived intact at runtime. A host wanting a router
 * navigation painted as a button had to choose between a type assertion and
 * losing the `href`; both were shipped, and both are the reason this ticket
 * exists.
 */
const ButtonRoot = React.forwardRef<HTMLButtonElement, ButtonProps>(
  (rawProps, ref) => {
    const {
      variant,
      color,
      size,
      loading,
      icon,
      iconPosition,
      glow,
      pulse,
      ripple,
      active,
      underline,
      weight, minTapHeight, inline, labelAlign,
      // The web label already wraps: nothing to do, and it never reaches the element.
      wrapLabel: _wrapLabel,
      children,
      disabled,
      progress,
      onClick,
      onFocus,
      onBlur,
      ...others
    } = resolveButtonProps(rawProps);
    // Every spelling of the test id the contract allows, mapped to the one the DOM reads.
    const ownTestId = resolveTestId(others, 'button');
    const testId = (suffix: string) => childTestId(others, suffix, 'button');
    const props = keepingFocus(withoutTestIdProps(others));
    const theme = useHeldTheme();
    const held = useHeldRoot();
    const press = useButtonPress({ progress, loading, disabled, type: props.type, onClick });
    const ground = groundOf(theme, press, { variant, color });

    const iconWithTestId = iconSlot({ icon, progress, loading, theme, ground, testId });

    // Only an icon, so the button is a square rather than a 64px slab.
    const iconOnly = isIconOnly({ icon, children });

    return (
      <StyledButton
        ref={ref}
        variant={muiVariantFor(variant)}
        color={muiColorFor(color)}
        size={muiSizeFor(size)}
        customVariant={variant}
        customColor={color}
        glow={glow}
        pulse={pulse}
        ripple={ripple}
        progressing={progress != null}
        held={press.held}
        busy={press.busy}
        underline={underline} labelAlign={labelAlign}
        disabled={press.disabled}
        // Only when held or in progress: an explicit undefined would erase the
        // aria-disabled MUI sets on a disabled link (href), which has no `disabled`.
        {...(press.ariaDisabled ? { 'aria-disabled': true } : {})}
        aria-busy={press.ariaBusy}
        disableRipple={!ripple || press.busy}
        // A solid button's focus cue is its ring, never the pulsate that lightens its fill (FUT-6374).
        focusRipple={focusRippleFor(variant)}
        startIcon={iconPosition === 'left' ? iconWithTestId : undefined}
        endIcon={iconPosition === 'right' ? iconWithTestId : undefined}
        onClick={press.onClick}
        onFocus={onFocus}
        onBlur={onBlur}
        sx={inline ? [buttonInline, buttonEmphasis(size, weight, minTapHeight)] : [buttonSize(size, iconOnly), buttonEmphasis(size, weight, minTapHeight)]}
        data-testid={ownTestId}
        data-variant={variant}
        {...held}
        {...pageInk(rawProps)}
        {...props}
        className={buttonClassName(active, press.busy, props.className)}
      >
        <ButtonContent progress={progress} loading={loading} theme={theme} ground={ground} testId={testId}>
          {children}
        </ButtonContent>
      </StyledButton>
    );
  },
);

ButtonRoot.displayName = 'Button';

/**
 * The cast is what publishes the generic — `forwardRef` cannot express
 * "renders as C, and takes C's props" on its own, so MUI's own components do
 * exactly this. `ButtonRoot` above is the implementation and is not exported.
 */
export const Button = ButtonRoot as ButtonComponent;
