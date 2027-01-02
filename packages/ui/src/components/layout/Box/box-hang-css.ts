import type { Theme } from '@mui/material/styles/index.js';

import type { BoxHang } from './box-hang';
import { lengthCss } from './box-px-css';

/** `hang` as CSS. */
export const hangSx = (theme: Theme, hang: BoxHang | undefined) =>
  hang !== undefined && {
    position: 'absolute',
    left: '50%',
    transform: 'translateX(-50%)',
    [hang.side === 'below' ? 'top' : 'bottom']: `calc(100% + ${lengthCss(theme, `px(${hang.gap})`)})`,
  };
