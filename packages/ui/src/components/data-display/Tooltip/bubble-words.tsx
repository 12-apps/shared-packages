import * as React from 'react';

import { OnPage } from '../../../platform/on-page';
import { OnFill } from '../../layout/Box/on-fill';

/**
 * A host's own words in a bubble, calculated on the `ground` it paints whatever the trigger stands on; one that keeps
 * `paper` of its own lets what lies around the trigger through. A string stays one: MUI names the trigger with it.
 */
export const bubbleWords = (words: React.ReactNode, ground: string, paper?: number): React.ReactNode => {
  if (typeof words !== 'object' || words === null) return words;
  return paper === undefined ? <OnFill fill={ground}>{words}</OnFill> : <OnPage veil paper={[paper]}>{words}</OnPage>;
};
