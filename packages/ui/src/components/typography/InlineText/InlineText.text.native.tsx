import * as React from 'react';

import { inLine, useWordsAround } from '../../../platform/words-around';
import { Text as OwnText } from '../Text/Text.native';
import type { InlineTextProps } from './InlineText.types.native';

/** The `Text` an `InlineText` outside any text is drawn as. Of a box around it takes the colour and the ink, not its side or its breaks. */
export function Text(props: InlineTextProps): React.JSX.Element {
  return inLine(useWordsAround(), <OwnText {...props} />);
}
