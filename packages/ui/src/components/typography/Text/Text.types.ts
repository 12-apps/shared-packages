import type React from 'react';

import type { TextBaseProps } from './Text.base';

export type { TextAlign, TextBaseProps, TextBelow, TextFamily, TextInk, TextOwnSize, TextSize, TextVariant, TextWeight } from './Text.base';

export interface TextProps
  extends TextBaseProps,
    Omit<React.HTMLAttributes<HTMLSpanElement>, 'color' | 'children'> {
  as?: keyof React.JSX.IntrinsicElements;
}
