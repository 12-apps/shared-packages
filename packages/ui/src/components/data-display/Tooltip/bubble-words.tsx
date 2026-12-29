import * as React from 'react';

import { onPage } from '../../../platform/on-page';
import { OnFill } from '../../layout/Box/on-fill';

/**
 * A host's own words in a bubble, calculated on the `ground` it paints whatever the trigger stands on; `glass` lets the
 * page through. A string stays one: MUI names the trigger with it.
 */
export const bubbleWords = (words: React.ReactNode, ground: string, variant?: string): React.ReactNode => {
  if (typeof words !== 'object' || words === null) return words;
  return variant === 'glass' ? onPage(<>{words}</>) : <OnFill fill={ground}>{words}</OnFill>;
};
