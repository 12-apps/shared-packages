import type { CSSProperties, JSX } from 'react';

import { Text } from '../Text';
import type { InlineTextProps } from './InlineText.types';
import { useWordsAround } from '../../../platform/words-around';

/** What the text around gives, for each thing the caller left out; its colour's own fade is the only one seen. */
const taken = ({ color, size, weight }: InlineTextProps, inherits: boolean): CSSProperties => ({
  fontFamily: 'inherit',
  letterSpacing: 'inherit',
  transition: 'none',
  ...(color === undefined && inherits ? { color: 'inherit' } : null),
  ...(size === undefined ? { fontSize: 'inherit', lineHeight: 'inherit' } : null),
  ...(weight === undefined ? { fontWeight: 'inherit' } : null),
});

/** Words that look like the text around them, but for what is given. See InlineText.md. */
export function InlineText(props: InlineTextProps): JSX.Element {
  const { within, color, ink } = useWordsAround();
  // Outside any text, a container that names a colour is what is around these words.
  const inherits = !(within && (color ?? ink));
  return <Text {...props} style={taken(props, inherits)} />;
}
