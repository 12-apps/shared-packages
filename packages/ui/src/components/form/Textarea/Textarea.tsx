import Box from '@mui/material/Box/index.js';
import FormHelperText from '@mui/material/FormHelperText/index.js';
import InputLabel from '@mui/material/InputLabel/index.js';
import TextareaAutosize from '@mui/material/TextareaAutosize/index.js';
import { alpha, styled, useTheme } from '@mui/material/styles/index.js';
import type { Theme } from '@mui/material/styles/index.js';
import React, { lazy, Suspense, useState } from 'react';

import { TEXTAREA_MIN_ROWS, TEXTAREA_SIZES } from './Textarea.metrics';
import {
  getColorFromTheme,
  textareaEmphasisStyles } from './Textarea.styles';

/**
 * The rich editor is LOADED ON DEMAND, not imported (12-51 follow-up).
 *
 * It renders only for `variant === 'rich'`, but a static import made every
 * consumer of a plain `<Textarea>` pay for it — 387 lines of toolbar plus the
 * MUI `Tooltip`, `IconButton` and `Divider` its formatting buttons need. That
 * is not theoretical: an adopting storefront imports this entry for a one-line
 * order note, and `Tooltip` (8.7 KiB) reached its EAGER chunk through here
 * while nothing on that critical path renders a tooltip at all.
 *
 * `variant` is a prop, so the branch cannot be decided at build time and no
 * amount of tree-shaking removes it. A lazy boundary is what expresses "only
 * the rich variant pays", and it costs the rich variant one microtask it can
 * afford — it is a text editor a user has already chosen to open, never a
 * first-paint element.
 */
const TextareaRichEditor = lazy(async () => ({
  default: (await import('./TextareaRichEditor')).TextareaRichEditor }));
import type { TextareaProps } from './Textarea.types';

import { fieldEdge } from '../../../tokens/field-edge';
import { fieldRadius } from '../../../tokens/field-radius';
import { FIELD_BORDER_WIDTH, fieldBorder } from '../../../tokens/field-height';
import { rem, rems, sxRem } from '../../../tokens/relative';
import type { SizeValue } from '../../../tokens/vocabulary';
import type { TextWeight } from '../../typography/Text/Text.base';
import { TEXT_WEIGHTS } from '../../typography/Text/Text.metrics';
import { wordHere } from '../../../tokens/words-on-fill';
import { helperInkSx } from '../../../tokens/helper-ink';

// Interface for styled component props
interface StyledTextareaProps {
  customVariant?: string;
  customColor?: string;
  customSize?: string;
  glow?: boolean;
  glass?: boolean;
  gradient?: boolean;
  error?: boolean;
  theme?: Theme;
}

// A size outside the scale adds nothing, so the box keeps its own defaults.
const sizeStyles = (theme: Theme, size: string) => {
  const step = TEXTAREA_SIZES[size as SizeValue];
  return step && {
    padding: rems(theme, step.vertical, step.horizontal),
    fontSize: rem(theme, step.fontSize) };
};

/** The glass a field and its label are drawn on. */
const glassPane = (theme: Theme) => ({ color: theme.palette.background.paper, share: 0.1 });

/** What is typed: on glass the ground shows through, on paper it does not. */
const typedInk = (theme: Theme, glass: boolean | undefined): string =>
  glass ? wordHere(theme, 'primary', glassPane(theme)) : theme.palette.text.primary;

// Glow animation for enhanced visual effects
const StyledTextarea = styled(TextareaAutosize, {
  shouldForwardProp: (prop) =>
    !['customVariant', 'customColor', 'customSize', 'glow', 'glass', 'gradient', 'error'].includes(
      prop as string,
    ) })<StyledTextareaProps>(({
  theme,
  customVariant,
  customColor = 'primary',
  customSize = 'md',
  glow,
  glass,
  gradient,
  error }) => {
  if (!theme) return {};
  const colorPalette = getColorFromTheme(theme, customColor);
  const errorColor = theme.palette.error;

  // No min-height here: the box's height is counted in LINES of its own text
  // (`minRows`). A pixel floor broke that twice over — it ignored the font, and
  // `TextareaAutosize` measures one row on a hidden copy carrying this same
  // class, so a "row" came out as the whole floor and `minRows={2}` drew about
  // 200px (FUT-3504, FUT-3534).
  const baseStyles = {
    width: '100%',
    fontFamily: theme.typography.fontFamily,
    borderRadius: fieldRadius(theme),
    border: error ? `${FIELD_BORDER_WIDTH}px solid ${errorColor.main}` : fieldBorder(theme),
    backgroundColor: theme.palette.background.paper,
    color: typedInk(theme, glass),
    transition: 'all 0.3s ease',
    resize: customVariant === 'resizable' ? 'vertical' : 'none',
    outline: 'none',
    ...sizeStyles(theme, customSize),

    '&::placeholder': {
      color: theme.palette.text.secondary,
      opacity: 0.7 },

    '&:hover': {
      borderColor: error ? errorColor.dark : colorPalette.main,
      backgroundColor: alpha(theme.palette.background.paper, 0.8) },

    // Focus is two pixels, like every other field's: the second is an inset
    // shadow, so the 1px resting border can thicken without the box moving.
    '&:focus': {
      borderColor: error ? errorColor.main : colorPalette.main,
      backgroundColor: theme.palette.background.paper,
      boxShadow: `inset 0 0 0 ${FIELD_BORDER_WIDTH}px ${error ? errorColor.main : colorPalette.main}, 0 0 0 ${rem(theme, 3)} ${alpha(error ? errorColor.main : colorPalette.main, 0.1)}` } };

  // Glass morphism effect
  return {
    ...baseStyles,
    ...textareaEmphasisStyles({ theme, colorPalette, glass, gradient, glow }) };
});

const StyledLabel = styled(InputLabel, {
  shouldForwardProp: (prop) => !['glass', 'error', 'labelWeight'].includes(prop as string) })<{ glass?: boolean; error?: boolean; labelWeight?: TextWeight }>(({ theme, glass, error, labelWeight }) => ({
  marginBottom: theme.spacing(1),
  fontWeight: TEXT_WEIGHTS[labelWeight ?? 'medium'],
  color: error ? theme.palette.error.main : wordHere(theme, 'primary', glass ? glassPane(theme) : undefined),
  ...(glass && {
    backgroundColor: alpha(theme.palette.background.paper, 0.1),
    backdropFilter: `blur(${rem(theme, 10)})`,
    padding: rems(theme, 4, 8),
    borderRadius: rem(theme, 4),
    border: `1px solid ${fieldEdge(theme)}`,
    display: 'inline-block' }) }));

// IconWrapper - replaced with inline Box component for better TypeScript compatibility
// const IconWrapper = styled(Box)<{ position: 'start' | 'end' }>(({ theme, position }) => {
//   const positionStyles = position === 'start' ? { left: '12px' } : { right: '12px' };
//   return {
//     position: 'absolute' as const,
//     top: '12px',
//     ...positionStyles,
//     color: theme.palette.text.secondary,
//     pointerEvents: 'none' as const,
//     zIndex: 1,
//   };
// });

// Rich text toolbar styling

const TEXTAREA_DEFAULTS = {
  variant: 'default',
  color: 'primary',
  size: 'md',
  error: false,
  glassLabel: false,
  glow: false,
  glass: false,
  gradient: false,
  iconPosition: 'start',
  // Four lines of its own text, whatever the variant or size (FUT-3534); a
  // screen that wants another height passes `minRows`.
  minRows: TEXTAREA_MIN_ROWS } satisfies Partial<TextareaProps>;

// Strips explicitly-undefined props before the merge, so `prop={undefined}`
// still falls back to the default as a destructuring default would.
const definedProps = (props: TextareaProps): Partial<TextareaProps> =>
  Object.fromEntries(
    Object.entries(props).filter(([, value]) => value !== undefined),
  ) as Partial<TextareaProps>;

// Label above, helper text below — identical for the plain and rich variants,
// which previously duplicated both.
const TextareaShell: React.FC<{
  testId?: string;
  label?: React.ReactNode;
  labelWeight?: TextWeight;
  glassLabel: boolean;
  error: boolean;
  helperText?: React.ReactNode;
  children: React.ReactNode;
}> = ({ testId, label, labelWeight, glassLabel, error, helperText, children }) => (
  <Box
    sx={{ position: 'relative', width: '100%' }}
    data-testid={testId ? `${testId}-wrapper` : undefined}
  >
    {label && (
      <StyledLabel glass={glassLabel} error={error} labelWeight={labelWeight}>
        {label}
      </StyledLabel>
    )}

    {children}

    {helperText && (
      <FormHelperText error={error} sx={[{ mt: 1 }, helperInkSx]}>
        {helperText}
      </FormHelperText>
    )}
  </Box>
);

const TextareaIcon: React.FC<{
  icon?: React.ReactNode;
  iconPosition: 'start' | 'end';
}> = ({ icon, iconPosition }) => (
  <Box
    sx={{
      position: 'absolute',
      top: sxRem(12),
      ...(iconPosition === 'start' ? { left: sxRem(12) } : { right: sxRem(12) }),
      color: 'text.secondary',
      pointerEvents: 'none',
      zIndex: 1 }}
  >
    {icon}
  </Box>
);

/**
 * The rich variant, kept out of the main component's body.
 *
 * Two reasons rather than one: the `Suspense` boundary and its props belong
 * together with the lazy import above, and the component that renders every
 * OTHER variant stays inside the size the complexity gate allows without
 * anything being suppressed.
 */
function RichVariant({
  shell,
  editor }: {
  shell: Omit<React.ComponentProps<typeof TextareaShell>, 'children'>;
  editor: React.ComponentProps<typeof TextareaRichEditor>;
}): React.JSX.Element {
  return (
    <TextareaShell {...shell}>
      {/*
        `null` rather than a spinner: the editor resolves from the same document
        the caller is already rendering, so a fallback would flash for a frame
        and read as a glitch rather than as loading.
      */}
      <Suspense fallback={null}>
        <TextareaRichEditor {...editor} />
      </Suspense>
    </TextareaShell>
  );
}

// Same gap either side; only which side it applies to changes. The previous
// version had `iconPosition === 'start' ? '40px' : '40px'`, a ternary whose
// two branches were identical. The icon's gutter is 40px at the design scale.
function withIconGutter(
  theme: Theme,
  style: React.CSSProperties | undefined,
  hasIcon: boolean,
  iconPosition: TextareaProps['iconPosition'],
): React.CSSProperties {
  if (!hasIcon) return { ...style };
  return { ...style, [iconPosition === 'start' ? 'paddingLeft' : 'paddingRight']: rem(theme, 40) };
}

export const Textarea: React.FC<TextareaProps> = (textareaProps) => {
  const {
    variant,
    color,
    size,
    error,
    helperText,
    label,
    labelWeight,
    glassLabel,
    glow,
    glass,
    gradient,
    icon,
    iconPosition,
    minRows,
    maxRows,
    style,
    'data-testid': dataTestId,
    dataTestId: dataTestIdCamelCase,
    ...props
  } = { ...TEXTAREA_DEFAULTS, ...definedProps(textareaProps) };

  // Read off the props rather than the merged object: the spread widens every
  // key to optional, which would lose what the variant union already proved.
  const { richEditorCopy } = textareaProps;

  const theme = useTheme();
  const [richTextValue, setRichTextValue] = useState('');
  const hasIcon = Boolean(icon);
  const testId = dataTestId || dataTestIdCamelCase;

  const textareaStyle = withIconGutter(theme, style, hasIcon, iconPosition);

  // If rich text variant, use the rich text editor
  if (variant === 'rich' && richEditorCopy) {
    return (
      <RichVariant
        shell={{ testId, label, labelWeight, glassLabel, error, helperText }}
        editor={{
          copy: richEditorCopy,
          value: richTextValue,
          onChange: setRichTextValue,
          placeholder: props.placeholder,
          error,
          glass,
          color,
          characterLimit: props.maxLength }}
      />
    );
  }

  return (
    <TextareaShell testId={testId} label={label} labelWeight={labelWeight} glassLabel={glassLabel} error={error} helperText={helperText}>
      <Box sx={{ position: 'relative' }}>
        {hasIcon && <TextareaIcon icon={icon} iconPosition={iconPosition} />}

        <StyledTextarea
          customVariant={variant}
          customColor={color}
          customSize={size}
          glow={glow}
          glass={glass}
          gradient={gradient}
          error={error}
          minRows={minRows}
          maxRows={variant === 'autosize' ? maxRows : undefined}
          style={textareaStyle}
          aria-label={label || props['aria-label']}
          data-testid={testId}
          {...props}
        />
      </Box>
    </TextareaShell>
  );
};

Textarea.displayName = 'Textarea';
