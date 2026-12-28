import type { BoxProps } from '@mui/material/Box/index.js';

import type { AspectRatioBaseProps } from './AspectRatio.base';

export type { AspectRatioBaseProps, AspectRatioVariant } from './AspectRatio.base';

export interface AspectRatioProps
  extends Omit<BoxProps, keyof AspectRatioBaseProps>,
    AspectRatioBaseProps {}
