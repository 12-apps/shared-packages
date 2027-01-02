import MuiButton from '@mui/material/Button/index.js';
import { styled, useTheme } from '@mui/material/styles/index.js';
import type { CSSObject, Theme } from '@mui/material/styles/index.js';
import * as React from 'react';

import { buttonPaper, resolveButtonProps } from './Button.helpers';
import { pressRippleStyles, quietPressStyles } from './Button.ripple';
import { buttonHeldStyles, heldFocusRing } from './Button.held';
import { buttonBelow } from './Button.below';
import { ButtonContent, LOADING_LABEL_STYLE } from './Button.content';
import { buttonProgressStyles, useButtonPress, type ButtonPressState } from './Button.progress';
import { BUTTON_ICON_GLYPH_SIZE, BUTTON_PILL_RADIUS, pressesOnALine } from './Button.metrics';
import { OnPage } from '../../../platform/on-page';
import { childTestId, resolveTestId, withoutTestIdProps } from '../../../platform/test-id';
import { fieldRadius } from '../../../tokens/field-radius';
import { rem } from '../../../tokens/relative';
import {
  buttonEmphasisStyles,
  buttonVariantStyles,
  getColorFromTheme,
  offStyles,
  iconAlignmentStyles,
  buttonInk,
  buttonSize,
  rippleUnderLabelStyles,
  buttonUnderlineStyles,
  buttonLabelStartStyles,
  buttonEmphasis,
  buttonInline,
  buttonShape,
} from './Button.styles';
import { focusRippleFor } from './Button.focus';
import type { ButtonComponent, ButtonOneLine, ButtonProps } from './Button.types';

/** What the button draws with; one prop, so the DOM never sees any of it. */
interface ButtonLook extends Pick<ButtonProps, 'glow' | 'pulse' | 'underline' | 'labelAlign'> {
  variant: string;
  color: string;
  progressing: boolean;
  /** The press is a line under the label, not a ring: see `pressesOnALine`. */
  line: boolean;
  held: boolean;
  busy: boolean;
  ground?: (own: CSSObject, over: CSSObject) => CSSObject;
}

/** Only a button that is off, disabled or loading, has that label calculated. */
const labelWhenOff = (off: boolean, ...of: Parameters<typeof offStyles>): CSSObject => (off ? { '&.Mui-disabled': offStyles(...of) } : {});

const StyledButton = styled(MuiButton, { shouldForwardProp: (prop) => prop !== 'look' })<{ look: ButtonLook }>(({
  theme,
  disabled,
  look: { variant, color, glow, pulse, progressing, line, held, busy, underline, labelAlign, ground },
}) => {
  const palette = getColorFromTheme(theme, color);

  const look = buttonVariantStyles(theme, variant, palette, color);
  const own: CSSObject = {
    textTransform: 'none',
    fontWeight: 500,
    borderRadius: fieldRadius(theme),
    transition: 'all 0.3s ease',
    position: 'relative',
    overflow: 'hidden',
    ...rippleUnderLabelStyles(pulse),
    // A pulse button keeps MUI's ripple layer (over the label), so it keeps MUI's ripple colour too.
    ...pressRippleStyles(theme, pulse ? undefined : variant, buttonInk(theme, variant, palette, color), palette.main),
    ...iconAlignmentStyles(theme),
    ...look,
    // A button held by its form keeps its own look, whatever is pressed.
    ...(held ? {} : quietPressStyles(theme, variant, look, line)),
    ...buttonEmphasisStyles(theme, palette, glow, pulse, variant, color),
    ...labelWhenOff(disabled || busy, theme, variant, palette, color),
  };
  /** What is drawn over the variant's look, on a soft ground too. */
  const over: CSSObject = {
    ...(progressing ? buttonProgressStyles(theme, palette) : {}),
    ...(held ? buttonHeldStyles(theme) : {}),
    // Loading keeps keyboard focus now (FUT-5466), so it needs a ring the
    // disabled look does not draw — the same one a held button gets.
    ...(busy ? heldFocusRing(theme) : {}),
    ...(underline ? buttonUnderlineStyles : {}),
    ...(labelAlign === 'start' ? buttonLabelStartStyles : {}),
  };
  return ground ? ground(own, over) : { ...own, ...over };
});

/** `shape`, `borderStyle` and `borderColor`, over the variant's own corner and line; MUI's disabled rule redraws the line. */
const edgeSx = ({ ends, borderStyle, borderColor }: { ends: ButtonProps['shape'] } & Pick<ButtonProps, 'borderStyle' | 'borderColor'>) => (theme: Theme): CSSObject => ({
  ...(ends ? { borderRadius: rem(theme, BUTTON_PILL_RADIUS) } : {}),
  ...(borderStyle ? { borderStyle, '&:hover, &.Mui-disabled': { borderStyle } } : {}),
  ...(borderColor ? { borderColor: theme.palette[borderColor] } : {}),
});

/** Our six variants collapse onto MUI's three; only outline and text differ. */
const muiVariantFor = (variant?: string): 'outlined' | 'text' | 'contained' => {
  if (variant === 'outline') return 'outlined';
  return variant === 'text' ? 'text' : 'contained';
};

/** What the words stand on: the grey of a disabled or loading button lies under a gradient, which stays painted. */
const paperOf = ({ variant, progress }: Pick<ButtonProps, 'variant' | 'progress'>, { disabled, busy, held }: ButtonPressState): ReturnType<typeof buttonPaper> =>
  buttonPaper(variant, disabled || busy, held || Boolean(progress) || variant === 'gradient');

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
const iconGlyphSize = (theme: Theme) => rem(theme, BUTTON_ICON_GLYPH_SIZE);

/**
 * The icon slot while loading keeps its glyph, transparent like the label
 * (FUT-3646): dropping it made an icon-and-label button jump 28px narrower the
 * moment it started loading, and a square icon button turn into a 64px slab.
 */
const iconSlotStyle = (theme: Theme, loading: boolean | undefined): React.CSSProperties => ({
  fontSize: iconGlyphSize(theme),
  ...(loading && LOADING_LABEL_STYLE),
});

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

/** The label drawn as it is, with or without a plain `noWrap`. */
const PLAIN_LABEL: ButtonOneLine = { Content: ButtonContent, styles: () => () => ({}) };

/** The icon, wrapped in its test-id slot; none while the button shows progress. */
function iconSlot({
  icon,
  progress,
  loading,
  theme,
  testId,
  paper,
}: Pick<ButtonProps, 'icon' | 'progress' | 'loading'> & {
  paper: ReturnType<typeof buttonPaper>;
  theme: Theme;
  testId: (suffix: string) => string | undefined;
}): React.ReactElement | undefined {
  if (!icon || progress) return undefined;
  return (
    <span data-testid={testId('icon')} style={iconSlotStyle(theme, loading)}>
      <OnPage {...paper}>{icon}</OnPage>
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
  return [active && 'active', busy && 'Mui-disabled', className].filter(Boolean).join(' ') || undefined;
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
      shape: ends, borderStyle, borderColor,
      weight, minTapHeight, minTapWidth, inline, labelAlign,
      tapSize, labelSize, paddingX, paddingY, dense, equalPart, noWrap, flex, below, ground,
      // The web label already wraps: nothing to do, and it never reaches the element.
      wrapLabel: _wrapLabel,
      children,
      disabled,
      progress,
      onClick,
      ...others
    } = resolveButtonProps(rawProps);
    // Every spelling of the test id the contract allows, mapped to the one the DOM reads.
    const ownTestId = resolveTestId(others, 'button');
    const testId = (suffix: string) => childTestId(others, suffix, 'button');
    const props = keepingFocus(withoutTestIdProps(others));
    const theme = useTheme();
    const onGround = ground?.(theme, variant, color);
    const { Content, styles: labelStyles } = noWrap instanceof Object ? noWrap : PLAIN_LABEL;
    const press = useButtonPress({ progress, loading, disabled, type: props.type, onClick });

    const paper = paperOf({ variant, progress }, press);
    const iconWithTestId = iconSlot({ paper, icon, progress, loading, theme, testId });

    // Only an icon, so the button is a square rather than a 64px slab.
    const iconOnly = isIconOnly({ icon, children });

    const shape = { tapSize, labelSize, sides: paddingX, ends: paddingY, dense, equalPart, noWrap: Boolean(noWrap), flex, below, inline, iconOnly };

    const mergedClassName = buttonClassName(active, press.busy, props.className);

    return (
      <StyledButton
        ref={ref}
        variant={muiVariantFor(variant)}
        color={muiColorFor(color)}
        size={muiSizeFor(size)}
        look={{
          variant, color, glow, pulse, underline, labelAlign,
          line: pressesOnALine(shape), progressing: progress != null, held: press.held, busy: press.busy, ground: onGround?.styles,
        }}
        disabled={press.disabled}
        // Only when held or in progress: an explicit undefined would erase the
        // aria-disabled MUI sets on a disabled link (href), which has no `disabled`.
        {...(press.ariaDisabled ? { 'aria-disabled': true } : {})}
        aria-busy={press.ariaBusy}
        disableRipple={!ripple || press.busy}
        // A variant that rings never pulsates: the pulsate lowers its label's contrast.
        focusRipple={focusRippleFor(variant, onGround)}
        startIcon={iconPosition === 'left' ? iconWithTestId : undefined}
        endIcon={iconPosition === 'right' ? iconWithTestId : undefined}
        onClick={press.onClick}
        sx={[inline ? buttonInline(minTapWidth) : buttonSize(size, iconOnly), buttonEmphasis(size, weight, minTapHeight, iconOnly), buttonShape(size, shape), ...buttonBelow(size, below, shape), labelStyles(size, shape), edgeSx({ ends, borderStyle, borderColor })]}
        data-testid={ownTestId}
        data-variant={variant}
        {...props}
        className={mergedClassName}
      >
        <OnPage {...paper}>
          <Content progress={progress} variant={variant} labelAlign={labelAlign} loading={loading} theme={theme} testId={testId}>
            {children}
          </Content>
        </OnPage>
        {onGround?.notice}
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
