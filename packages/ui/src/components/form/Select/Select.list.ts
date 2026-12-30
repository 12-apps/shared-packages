import type { SxProps, Theme } from '@mui/material/styles/index.js';

import { SELECT_MENU } from './Select.metrics';
import type { SelectListProps, SelectProps } from './Select.types';

import { rem } from '../../../tokens/relative';
import { RAISED_POPUP } from '../../../utils/raised-paper';

type MenuProps = NonNullable<SelectProps['MenuProps']>;

/** `placement="top"`: the list's bottom edge on the field's top one. */
const ABOVE: Pick<MenuProps, 'anchorOrigin' | 'transformOrigin'> = {
  anchorOrigin: { vertical: 'top', horizontal: 'left' },
  transformOrigin: { vertical: 'bottom', horizontal: 'left' },
};

const TOUCH_ROWS = {
  '& .MuiMenuItem-root': { minHeight: (theme: Theme) => rem(theme, SELECT_MENU.touchRowMinHeight), whiteSpace: 'normal' },
} as const;

/** Silent (`/ ''`): the row already announces itself as chosen. */
const TICKED_ROWS = {
  '& .MuiMenuItem-root.Mui-selected::after': {
    content: `'${SELECT_MENU.tick.mark}' / ''`,
    marginLeft: 'auto',
    paddingLeft: (theme: Theme) => rem(theme, SELECT_MENU.tick.gap),
    fontWeight: SELECT_MENU.tick.weight,
  },
} as const;

/** The caller's cap, and never past what MUI leaves the list in the window. */
const capped = (maxHeight: number) => (theme: Theme): string =>
  `min(${rem(theme, maxHeight)}, calc(100% - ${rem(theme, SELECT_MENU.maxHeightInset)}))`;

/** What the list's own props say, as MUI's `MenuProps`; the caller's `MenuProps` win over them. */
export function listMenuProps(
  own: SelectProps['MenuProps'],
  maxHeight?: number,
  { placement, tickChosen, touchRows }: Omit<SelectListProps, 'maxHeight'> = {},
): MenuProps {
  const sx: SxProps<Theme> = [
    ...RAISED_POPUP,
    maxHeight === undefined ? {} : { '& .MuiMenu-paper': { maxHeight: capped(maxHeight) } },
    touchRows ? TOUCH_ROWS : {},
    tickChosen ? TICKED_ROWS : {},
    own?.sx ?? {},
  ].flat() as SxProps<Theme>;
  return { ...(placement === 'top' ? ABOVE : {}), ...own, sx };
}
