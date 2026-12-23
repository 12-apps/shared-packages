import type React from 'react';

import type { BlockquoteBaseProps } from './Blockquote.base';

export type { BlockquoteBaseProps, BlockquoteVariant } from './Blockquote.base';

/** The web `Blockquote`: the shared contract, plus everything a `<blockquote>` accepts. */
export interface BlockquoteProps
  extends BlockquoteBaseProps,
    Omit<React.HTMLAttributes<HTMLElement>, 'color' | 'children'> {}
