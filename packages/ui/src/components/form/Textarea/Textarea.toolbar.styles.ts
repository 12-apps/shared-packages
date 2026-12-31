import type { CSSObject, Theme } from '@mui/material/styles/index.js';

import { floatAnimation, GLASS, paperGlass } from './Textarea.styles';
import { fieldRadius } from '../../../tokens/field-radius';
import { wordOnPaint } from '../../../tokens/painted-ground';
import { rem } from '../../../tokens/relative';
import { roleWash, roleWashWord } from '../../../tokens/role-paint';

/** The wash of a format that applies at the caret, and of a button under the pointer. */
const BUTTON_WASH = { active: 0.1, hover: 0.15 } as const;

/** The icons on a glass toolbar, which the fill around shows through: held on the pane, and on a button's washes over it. */
const iconsOnGlass = (theme: Theme) => {
  const { primary, text } = theme.palette;
  const pane = paperGlass(theme, GLASS.rest);
  const washes = Object.values(BUTTON_WASH).map((share) => roleWash(primary, share));
  return { '--rich-icon': wordOnPaint(theme, text.secondary, [pane]), '--rich-icon-on': wordOnPaint(theme, roleWashWord(primary), [pane, washes], primary.main) };
};

/** The bar of formats over the editor. */
export const toolbarStyles = ({ theme, glass }: { theme: Theme; glass?: boolean }): CSSObject => ({
  display: 'flex',
  alignItems: 'center',
  gap: theme.spacing(0.5),
  padding: theme.spacing(1),
  borderRadius: `${fieldRadius(theme)}px ${fieldRadius(theme)}px 0 0`,
  borderBottom: `1px solid ${theme.palette.divider}`,
  background: glass ? paperGlass(theme, GLASS.rest) : theme.palette.background.paper,
  ...(glass && {
    ...iconsOnGlass(theme),
    backdropFilter: `blur(${rem(theme, 15)})` }),
  '& .MuiDivider-root': {
    height: rem(theme, 24),
    margin: `0 ${theme.spacing(1)}` } });

/** A format's button: `active` where the format applies at the caret. */
export const toolbarButtonStyles = ({ theme, active }: { theme: Theme; active?: boolean }): CSSObject => ({
  padding: theme.spacing(0.75),
  borderRadius: theme.spacing(0.5),
  color: active ? `var(--rich-icon-on, ${roleWashWord(theme.palette.primary)})` : `var(--rich-icon, ${theme.palette.text.secondary})`,
  backgroundColor: active ? roleWash(theme.palette.primary, BUTTON_WASH.active) : 'transparent',
  transition: 'all 0.2s ease',
  position: 'relative',
  overflow: 'hidden',
  // The ripple spreads under the icon, never over it.
  isolation: 'isolate',

  '&::before': {
    zIndex: -1,
    content: '""',
    position: 'absolute',
    top: '50%',
    left: '50%',
    width: 0,
    height: 0,
    borderRadius: '50%',
    backgroundColor: roleWash(theme.palette.primary, 0.3),
    transform: 'translate(-50%, -50%)',
    transition: 'width 0.3s, height 0.3s' },

  '&:hover': {
    color: `var(--rich-icon-on, ${roleWashWord(theme.palette.primary)})`,
    backgroundColor: roleWash(theme.palette.primary, BUTTON_WASH.hover),
    transform: `translateY(${rem(theme, -1)})`,
    animation: `${floatAnimation(theme)} 1.5s ease-in-out infinite`,

    '&::before': {
      width: '100%',
      height: '100%' } },

  '&:active': {
    transform: 'scale(0.95)' } });
