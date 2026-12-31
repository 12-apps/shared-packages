import CancelIcon from '@mui/icons-material/Cancel';
import MuiChip from '@mui/material/Chip/index.js';
import { forwardRef } from 'react';

import { chipRole, deletesFromRoot, isClickable, makeTestId } from './Chip.helpers';
import { chipMuiSize } from './Chip.metrics';
import {
  avatarFor,
  chipStyles,
  discOf,
  iconWithTestId,
  makeKeyDownHandler,
} from './Chip.styles';
import type { ChipProps } from './Chip.types';
import { EN_US_COMMON_LABELS } from '../../../copy/en-US.common';

type MuiChipColor =
  | 'primary'
  | 'secondary'
  | 'error'
  | 'info'
  | 'success'
  | 'warning'
  | 'default';

/**
 * `danger` and `neutral` are ours; the rest are MUI's own names already.
 *
 * The same boundary translation `Button` performs, and it must stay a
 * translation rather than a cast: a cast is what let `danger` through untouched
 * and had MUI silently fall back to grey.
 *
 * `neutral` maps to `default`, not to `inherit` as it does on a button. A chip's
 * unaccented state is a real palette entry with its own fill; `inherit` would
 * take the surrounding text colour and paint a chip that reads as disabled.
 */
const muiColorFor = (color: NonNullable<ChipProps['color']>): MuiChipColor => {
  if (color === 'danger') return 'error';
  return color === 'neutral' ? 'default' : color;
};

/** `soft` is ours: MUI has two variants, so it paints as `filled` and `chipStyles` tints it. */
const muiVariantFor = (variant: NonNullable<ChipProps['variant']>): 'filled' | 'outlined' =>
  variant === 'soft' ? 'filled' : variant;

/**
 * A named control rather than a bare svg: MUI wires the click to whatever node
 * it is handed, and `chipStyles` gives it a 40px hit area. It is a tab stop that
 * Enter and Space activate, like any button: a role without a tab stop left the
 * remove reachable only by an unannounced Delete on the chip (FUT-6468).
 */
const deleteControl = (
  label: string | undefined,
  testId: string,
  onDelete: (() => void) | undefined,
  disabled: boolean | undefined,
) => (
  <span
    role="button"
    tabIndex={disabled ? -1 : 0}
    aria-label={label ?? EN_US_COMMON_LABELS.delete}
    data-testid={testId}
    onKeyDown={(event) => {
      if (event.key !== 'Enter' && event.key !== ' ') return;
      // The chip's own handler would read Enter as a click on the chip.
      event.preventDefault();
      event.stopPropagation();
      if (!disabled) onDelete?.();
    }}
  >
    <CancelIcon fontSize="inherit" aria-hidden />
  </span>
);

export const Chip = forwardRef<HTMLDivElement, ChipProps>(({
  label,
  variant = 'filled',
  size = 'md',
  color = 'primary',
  avatarSrc,
  avatar,
  icon,
  selected,
  selectable,
  deletable,
  disabled,
  onClick,
  onDelete,
  deleteLabel,
  tapFloor,
  weight,
  labelSize,
  wrapLabel,
  inline,
  dashed,
  className,
  dataTestId,
  // React Native's spelling of the same id; it names the component on both
  // sides and must not reach the DOM as an attribute.
  testID,
  ...props
}, ref) => {
  const chipId = testID ?? dataTestId;
  const testId = makeTestId(chipId);
  const clickable = isClickable(disabled, onClick, selectable);
  const face = avatarFor(avatar, avatarSrc);

  return (
    <MuiChip
      ref={ref}
      label={<span data-testid={testId('label')}>{label}</span>}
      variant={muiVariantFor(variant)}
      size={chipMuiSize(size)}
      color={muiColorFor(color)}
      avatar={face}
      icon={iconWithTestId(icon, testId('icon'))}
      onDelete={deletable ? onDelete : undefined}
      deleteIcon={deletable ? deleteControl(deleteLabel, testId('delete'), onDelete, disabled) : undefined}
      disabled={disabled}
      // MUI keeps an `onDelete` root a tab stop while disabled, where it draws
      // no focus ring: a disabled chip of any kind leaves the tab order.
      skipFocusWhenDisabled
      clickable={clickable}
      onClick={clickable ? onClick : undefined}
      onKeyDown={makeKeyDownHandler({ disabled, deletable, selectable, onClick, onDelete })}
      className={className}
      role={chipRole(selectable, onClick)}
      aria-selected={selectable ? selected : undefined}
      data-testid={chipId || 'chip'}
      sx={chipStyles({ variant, color, selected, clickable, disc: discOf(face), tapFloor, weight, labelSize, wrapLabel, muiSize: chipMuiSize(size), inline, dashed, deletes: deletesFromRoot(disabled, deletable, onDelete) })}
      {...props}
    />
  );
});

Chip.displayName = 'Chip';
