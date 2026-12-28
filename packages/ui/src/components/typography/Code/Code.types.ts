import type React from 'react';

import type { CodeBaseProps } from './Code.base';

export type { CodeBaseProps, CodeVariant } from './Code.base';

/** The web `Code`: the shared contract, plus everything its `<span>` or `<div>` accepts. */
export interface CodeProps extends CodeBaseProps, Omit<React.HTMLAttributes<HTMLElement>, 'children'> {}
